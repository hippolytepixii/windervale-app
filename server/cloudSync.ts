import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { db, dbPath } from './db.js';

function normalizeGithubRepo(raw: string): string {
  let s = (raw || '').trim();
  s = s.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  s = s.replace(/\.git$/i, '');
  s = s.replace(/^\/+|\/+$/g, '');
  s = s.replace(/\s+/g, '');
  return s;
}

const GITHUB_TOKEN = (process.env.GITHUB_STORAGE_TOKEN || process.env.PERSISTENCE_GITHUB_TOKEN || '').trim();
const GITHUB_REPO = normalizeGithubRepo(process.env.GITHUB_STORAGE_REPO || process.env.PERSISTENCE_GITHUB_REPO || '');
const GITHUB_BRANCH = (process.env.GITHUB_STORAGE_BRANCH || 'main').trim();

export function isCloudSyncEnabled(): boolean {
  return Boolean(GITHUB_TOKEN && GITHUB_REPO && GITHUB_REPO.includes('/'));
}

export function getCloudSyncDiagnostics() {
  return {
    enabled: isCloudSyncEnabled(),
    has_token: Boolean(GITHUB_TOKEN),
    repo: GITHUB_REPO || null,
    branch: GITHUB_BRANCH,
    restore_status: process.env.WINDERVALE_CLOUD_RESTORE_STATUS || 'not_run',
  };
}

function githubHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'windervale-cloud-sync',
    ...extra,
  };
}

async function getRemoteFileSha(remotePath: string): Promise<string | null> {
  try {
    const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/${remotePath}?ref=${encodeURIComponent(GITHUB_BRANCH)}`;
    const res = await fetch(url, { headers: githubHeaders() });
    if (res.status === 404) return null;
    if (!res.ok) return null;
    const data = (await res.json()) as { sha?: string };
    return data.sha || null;
  } catch {
    return null;
  }
}

async function putRemoteFile(remotePath: string, contentBuffer: Buffer, commitMessage: string): Promise<boolean> {
  if (!isCloudSyncEnabled()) return false;
  const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/${remotePath}`;
  const base64Content = contentBuffer.toString('base64');

  // Attempt up to 2 times in case SHA changed concurrently
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const sha = await getRemoteFileSha(remotePath);
      const body: Record<string, any> = {
        message: commitMessage,
        content: base64Content,
        branch: GITHUB_BRANCH,
      };
      if (sha) body.sha = sha;

      const res = await fetch(url, {
        method: 'PUT',
        headers: githubHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(body),
      });

      if (res.ok) return true;
      if (res.status === 409 && attempt === 0) continue;

      const errText = await res.text().catch(() => '');
      console.error(`[WINDERVALE CLOUD SYNC] Failed to save ${remotePath} (HTTP ${res.status}):`, errText.slice(0, 200));
      return false;
    } catch (err) {
      console.error(`[WINDERVALE CLOUD SYNC] Network error saving ${remotePath}:`, err);
      return false;
    }
  }
  return false;
}

// Single-flight serialized SQLite backup -> gzip -> GitHub Private Repo
let syncTimer: NodeJS.Timeout | null = null;
let syncInFlight = false;
let syncDirty = false;

export async function flushDatabaseCloudSync(): Promise<boolean> {
  if (!isCloudSyncEnabled()) return false;
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (syncInFlight) {
    syncDirty = true;
    return false;
  }

  syncInFlight = true;
  syncDirty = false;
  const tmpPath = `${dbPath}.cloudsync.tmp`;

  try {
    // Atomic crash-safe online SQLite backup
    await db.backup(tmpPath);
    const rawBuffer = fs.readFileSync(tmpPath);
    const compressed = zlib.gzipSync(rawBuffer, { level: 6 });

    const ok = await putRemoteFile(
      'windervale.db.gz',
      compressed,
      `sync: database snapshot ${new Date().toISOString()}`
    );

    if (ok) {
      console.log(`[WINDERVALE CLOUD SYNC] Database snapshot persisted (${Math.round(compressed.length / 1024)} KB gzipped)`);
    }
    return ok;
  } catch (err) {
    console.error('[WINDERVALE CLOUD SYNC] Backup/sync error:', err);
    return false;
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    syncInFlight = false;
    if (syncDirty) {
      syncDirty = false;
      scheduleDatabaseCloudSync(false);
    }
  }
}

export function scheduleDatabaseCloudSync(immediate = false): void {
  if (!isCloudSyncEnabled()) return;
  if (immediate) {
    void flushDatabaseCloudSync();
    return;
  }
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void flushDatabaseCloudSync();
  }, 2500);
}

export async function uploadFileToCloud(filename: string, buffer: Buffer): Promise<boolean> {
  if (!isCloudSyncEnabled()) return false;
  const safeName = path.basename(filename);
  const ok = await putRemoteFile(
    `uploads/${safeName}`,
    buffer,
    `upload: ${safeName}`
  );
  if (ok) {
    console.log(`[WINDERVALE CLOUD SYNC] Persisted upload: uploads/${safeName} (${Math.round(buffer.length / 1024)} KB)`);
  }
  return ok;
}

export async function fetchUploadFromCloud(filename: string): Promise<Buffer | null> {
  if (!isCloudSyncEnabled()) return null;
  const safeName = path.basename(filename);
  try {
    const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/uploads/${encodeURIComponent(safeName)}?ref=${encodeURIComponent(GITHUB_BRANCH)}`;
    const res = await fetch(url, {
      headers: githubHeaders({ Accept: 'application/vnd.github.raw+json' }),
    });
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    return Buffer.from(arrayBuf);
  } catch (err) {
    console.error(`[WINDERVALE CLOUD SYNC] Error fetching upload ${safeName}:`, err);
    return null;
  }
}
