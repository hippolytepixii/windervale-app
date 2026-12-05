import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const serverPath = path.resolve(__dirname, 'server/index.ts');
const tsxCli = path.resolve(__dirname, 'node_modules/tsx/dist/cli.mjs');

console.log('[WINDERVALE] Launching server from index.js wrapper...');
console.log(`[WINDERVALE] Node binary: ${process.execPath}`);
console.log(`[WINDERVALE] tsx CLI: ${tsxCli}`);
console.log(`[WINDERVALE] Server script: ${serverPath}`);
console.log(`[WINDERVALE] PORT: ${process.env.PORT || 3001}`);

if (!fs.existsSync(serverPath)) {
  console.error(`[WINDERVALE FATAL] Server entrypoint not found at: ${serverPath}`);
  process.exit(1);
}

function normalizeGithubRepo(raw) {
  let s = (raw || '').trim();
  s = s.replace(/^https?:\/\/(www\.)?github\.com\//i, '');
  s = s.replace(/\.git$/i, '');
  s = s.replace(/^\/+|\/+$/g, '');
  s = s.replace(/\s+/g, '');
  return s;
}

// Restore SQLite database from private GitHub storage before starting server (for $0/mo Render Free persistence)
async function restoreDatabaseFromCloudIfConfigured() {
  const token = (process.env.GITHUB_STORAGE_TOKEN || process.env.PERSISTENCE_GITHUB_TOKEN || '').trim();
  const repo = normalizeGithubRepo(process.env.GITHUB_STORAGE_REPO || process.env.PERSISTENCE_GITHUB_REPO || '');
  const branch = (process.env.GITHUB_STORAGE_BRANCH || 'main').trim();

  if (!token || !repo || !repo.includes('/')) {
    console.log(`[WINDERVALE CLOUD SYNC] Disabled (hasToken=${Boolean(token)}, repo="${repo}")`);
    process.env.WINDERVALE_CLOUD_RESTORE_STATUS = `disabled:hasToken=${Boolean(token)},repo=${repo || 'missing'}`;
    return;
  }

  // If a mounted Render Persistent Disk already has a DB, do not overwrite it
  const persistentDir = (process.env.RENDER_DISK_PATH || process.env.DATA_DIR || '').trim() ||
    (process.platform !== 'win32' && fs.existsSync('/var/data') ? '/var/data' : '');
  const targetDbPath = persistentDir
    ? path.join(path.resolve(persistentDir), 'windervale.db')
    : path.resolve(__dirname, 'windervale.db');

  if (persistentDir && fs.existsSync(targetDbPath)) {
    console.log(`[WINDERVALE CLOUD SYNC] Persistent disk DB already present at ${targetDbPath}`);
    return;
  }

  console.log(`[WINDERVALE CLOUD SYNC] Checking private cloud storage (${repo}) for database snapshot...`);
  try {
    const url = `https://api.github.com/repos/${repo}/contents/windervale.db.gz?ref=${encodeURIComponent(branch)}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.raw+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'windervale-cloud-sync',
      },
    });

    if (res.status === 404) {
      console.log('[WINDERVALE CLOUD SYNC] No snapshot in cloud yet (fresh start). First write will create one automatically.');
      process.env.WINDERVALE_CLOUD_RESTORE_STATUS = 'http_404_not_found';
      return;
    }

    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      console.error(`[WINDERVALE CLOUD SYNC] Failed to fetch snapshot (HTTP ${res.status}): ${errTxt.slice(0, 160)}`);
      process.env.WINDERVALE_CLOUD_RESTORE_STATUS = `http_${res.status}:${errTxt.slice(0, 100)}`;
      return;
    }

    const compressed = Buffer.from(await res.arrayBuffer());
    const dbBuffer = zlib.gunzipSync(compressed);

    // Clean any stale WAL/SHM files before placing restored DB
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${targetDbPath}${suffix}`;
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }

    fs.writeFileSync(targetDbPath, dbBuffer);
    process.env.WINDERVALE_CLOUD_RESTORE_STATUS = `restored_${Math.round(dbBuffer.length / 1024)}KB`;
    console.log(`[WINDERVALE CLOUD SYNC] Restored live database from cloud (${Math.round(dbBuffer.length / 1024)} KB -> ${targetDbPath})`);
  } catch (err) {
    process.env.WINDERVALE_CLOUD_RESTORE_STATUS = `error:${String(err?.message || err).slice(0, 100)}`;
    console.error('[WINDERVALE CLOUD SYNC] Error restoring database from cloud:', err);
  }
}

await restoreDatabaseFromCloudIfConfigured();

// If local tsx cli exists, invoke it via node directly without subshell
let child;
if (fs.existsSync(tsxCli)) {
  child = spawn(process.execPath, [tsxCli, serverPath], {
    stdio: 'inherit',
    shell: false,
    env: process.env,
  });
} else {
  // Fallback to npx tsx without shell option
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  child = spawn(cmd, ['tsx', serverPath], {
    stdio: 'inherit',
    shell: false,
    env: process.env,
  });
}

// Forward termination signals cleanly so child can flush pending cloud sync
process.on('SIGTERM', () => {
  if (child && !child.killed) child.kill('SIGTERM');
});
process.on('SIGINT', () => {
  if (child && !child.killed) child.kill('SIGINT');
});

child.on('exit', (code) => {
  console.log(`[WINDERVALE] Child process exited with code ${code}`);
  process.exit(code ?? 0);
});

child.on('error', (err) => {
  console.error('[WINDERVALE FATAL] Failed to spawn server process:', err);
  process.exit(1);
});
