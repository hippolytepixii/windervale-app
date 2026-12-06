import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isTestRun =
  process.env.NODE_ENV === 'test' ||
  process.env.TEST_DB === 'true' ||
  process.argv.some(arg => arg.includes('test.ts') || arg.includes('test.js'));

// Auto-detect Render Persistent Disk (/var/data) or explicit RENDER_DISK_PATH / DATA_DIR
function resolvePersistentDataDir(): string | null {
  if (isTestRun) return null;
  const envDir = (process.env.RENDER_DISK_PATH || process.env.DATA_DIR || '').trim();
  if (envDir) {
    try {
      if (!fs.existsSync(envDir)) fs.mkdirSync(envDir, { recursive: true });
      return path.resolve(envDir);
    } catch {}
  }
  if (process.platform !== 'win32' && fs.existsSync('/var/data')) {
    return '/var/data';
  }
  return null;
}

export const PERSISTENT_DATA_DIR = resolvePersistentDataDir();

const dbFile = isTestRun ? 'windervale_test.db' : 'windervale.db';
export const dbPath = PERSISTENT_DATA_DIR
  ? path.join(PERSISTENT_DATA_DIR, dbFile)
  : path.resolve(__dirname, '..', dbFile);

if (!isTestRun) {
  console.log(
    PERSISTENT_DATA_DIR
      ? `[WINDERVALE STORAGE] Persistent Disk ACTIVE at ${PERSISTENT_DATA_DIR} (DB: ${dbPath})`
      : `[WINDERVALE STORAGE] Using local directory (DB: ${dbPath})`
  );
}

export const db = new Database(dbPath);

// Enable foreign keys and WAL mode for high performance & reliability
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT DEFAULT 'creative',
      email_verified INTEGER DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profiles (
      user_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      handle TEXT UNIQUE NOT NULL,
      avatar_url TEXT,
      location TEXT,
      country TEXT,
      latitude REAL,
      longitude REAL,
      bio TEXT,
      disciplines TEXT, -- JSON array of strings
      roles_list TEXT, -- JSON array of strings
      practices TEXT, -- JSON array of strings
      interests TEXT, -- JSON array of strings
      selected_works TEXT, -- JSON array of {title, year, role, description, link}
      external_links TEXT, -- JSON array of {platform, url}
      availability TEXT DEFAULT 'Available for projects',
      collaboration_interests TEXT,
      visibility TEXT DEFAULT 'public',
      location_visibility INTEGER DEFAULT 1,
      approval_status TEXT DEFAULT 'approved', -- 'pending', 'approved', 'rejected', 'banned'
      verification_status TEXT DEFAULT 'verified', -- 'unverified', 'pending', 'verified'
      verification_submitted_at TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS legal_documents (
      id TEXT PRIMARY KEY,
      doc_type TEXT NOT NULL, -- 'terms', 'privacy', 'guidelines'
      version TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      effective_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS legal_acceptances (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      doc_version TEXT NOT NULL,
      accepted_at TEXT NOT NULL,
      status TEXT DEFAULT 'accepted',
      ip_hint TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT DEFAULT 'pending', -- 'pending', 'accepted', 'declined'
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS connection_messages (
      id TEXT PRIMARY KEY,
      connection_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (connection_id) REFERENCES connections(id) ON DELETE CASCADE,
      FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      project_type TEXT NOT NULL, -- 'film', 'music', 'writing', 'photography', 'art', 'exhibition', 'publication', 'research', 'interdisciplinary', 'other'
      status TEXT NOT NULL, -- 'idea', 'planning', 'in progress', 'completed', 'released', 'archived'
      description TEXT,
      cover_image TEXT,
      location TEXT,
      target_date TEXT,
      visibility TEXT DEFAULT 'private',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_members (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL, -- 'owner', 'member', 'viewer'
      contribution_area TEXT,
      joined_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(project_id, user_id)
    );

    -- 01. BUILD Tasks
    CREATE TABLE IF NOT EXISTS workspace_tasks (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'todo', -- 'todo', 'in_progress', 'completed'
      priority TEXT DEFAULT 'normal', -- 'urgent', 'normal', 'low'
      assignee_id TEXT,
      deadline TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL
    );

    -- 03. CAPTURE
    CREATE TABLE IF NOT EXISTS captures (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      capture_type TEXT DEFAULT 'note', -- 'idea', 'thought', 'note', 'reference', 'link', 'fragment'
      tags TEXT, -- JSON array
      is_pinned INTEGER DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 04. STUDIO
    CREATE TABLE IF NOT EXISTS studio_assets (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      asset_type TEXT NOT NULL, -- 'script', 'moodboard', 'audio', 'video', 'reference', 'document'
      file_url TEXT NOT NULL,
      file_size TEXT,
      notes TEXT,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 05. MILESTONES
    CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'upcoming', -- 'upcoming', 'in_progress', 'completed'
      progress INTEGER DEFAULT 0,
      deliverables TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 06. MEMORY
    CREATE TABLE IF NOT EXISTS project_memory (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_type TEXT DEFAULT 'milestone', -- 'milestone', 'change', 'pivot', 'insight', 'archival'
      summary TEXT NOT NULL,
      full_context TEXT,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 07. DECISIONS
    CREATE TABLE IF NOT EXISTS decisions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      decision_date TEXT NOT NULL,
      why_context TEXT NOT NULL,
      details TEXT,
      made_by TEXT NOT NULL,
      category TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 08. RIGHTS
    CREATE TABLE IF NOT EXISTS rights (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      contributor_name TEXT NOT NULL,
      user_id TEXT,
      role TEXT NOT NULL,
      ownership_percentage REAL NOT NULL,
      rights_details TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    -- 09. AGREEMENTS
    CREATE TABLE IF NOT EXISTS agreements (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      terms TEXT NOT NULL,
      status TEXT DEFAULT 'draft', -- 'draft', 'open', 'agreed', 'archived'
      participants TEXT, -- JSON array of strings
      signed_by TEXT, -- JSON array of { user_id, name, signed_at }
      effective_date TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 10. MONEY
    CREATE TABLE IF NOT EXISTS financial_transactions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      type TEXT NOT NULL, -- 'funding', 'expense', 'payment', 'revenue'
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'INR',
      category TEXT NOT NULL,
      description TEXT,
      transaction_date TEXT NOT NULL,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 11. OUTCOME
    CREATE TABLE IF NOT EXISTS outcomes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      outcome_type TEXT NOT NULL, -- 'completion', 'release', 'publication', 'screening', 'exhibition', 'festival', 'distribution', 'sale', 'press'
      event_date TEXT NOT NULL,
      venue_or_channel TEXT,
      impact_notes TEXT,
      external_url TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 09. DISTRIBUTION
    CREATE TABLE IF NOT EXISTS distribution_records (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL, -- 'release', 'festival', 'licensing', 'audience'
      status TEXT NOT NULL DEFAULT 'planned', -- 'planned', 'submitted', 'selected', 'active', 'completed'
      target_date TEXT,
      platform_or_partner TEXT,
      territory_or_details TEXT,
      notes TEXT,
      external_url TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 12. CREDITS
    CREATE TABLE IF NOT EXISTS credits (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      role_title TEXT NOT NULL, -- e.g. 'DIRECTED BY', 'WRITTEN BY', 'SOUND'
      contributor_name TEXT NOT NULL,
      user_id TEXT,
      notes TEXT,
      display_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL, -- 'connection', 'project_invite', 'workspace', 'system'
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT,
      is_read INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS library_posts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subtitle TEXT,
      author_name TEXT NOT NULL,
      author_id TEXT,
      category TEXT NOT NULL, -- 'essay', 'interview', 'poetry', 'photography', 'research', 'manifesto'
      content TEXT NOT NULL,
      reading_time TEXT,
      cover_image TEXT,
      tags TEXT, -- JSON array
      published_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fund_grants (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      funder_name TEXT NOT NULL,
      grant_amount REAL NOT NULL,
      currency TEXT DEFAULT 'INR',
      deadline TEXT NOT NULL,
      status TEXT DEFAULT 'open', -- 'open', 'reviewing', 'awarded'
      description TEXT NOT NULL,
      eligibility TEXT NOT NULL,
      criteria TEXT, -- JSON
      supported_disciplines TEXT -- JSON
    );

    CREATE TABLE IF NOT EXISTS fund_applications (
      id TEXT PRIMARY KEY,
      grant_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      applicant_id TEXT NOT NULL,
      proposal TEXT NOT NULL,
      requested_amount REAL NOT NULL,
      status TEXT DEFAULT 'submitted', -- 'draft', 'submitted', 'under_review', 'approved', 'declined'
      submitted_at TEXT NOT NULL,
      FOREIGN KEY (grant_id) REFERENCES fund_grants(id) ON DELETE CASCADE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (applicant_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      owner_id TEXT NOT NULL,
      pin_hash TEXT,
      is_locked INTEGER DEFAULT 0,
      sensitive_lock_enabled INTEGER DEFAULT 0,
      sensitive_pin_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workspace_members (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member', -- 'owner', 'admin', 'editor', 'member', 'viewer'
      joined_at TEXT NOT NULL,
      FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(workspace_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS rights_history (
      id TEXT PRIMARY KEY,
      right_id TEXT NOT NULL,
      project_id TEXT NOT NULL,
      version INTEGER DEFAULT 1,
      changes_summary TEXT NOT NULL,
      changed_by TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS workspace_activities (
      id TEXT PRIMARY KEY,
      workspace_id TEXT,
      project_id TEXT,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      module_key TEXT NOT NULL,
      action_type TEXT NOT NULL,
      title TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    );

    -- ========================================================
    -- PRE-LAUNCH ENTERPRISE ENHANCEMENT: STAGE 1 RELATIONAL TABLES
    -- ========================================================

    -- 1. Structured Agreement Clauses
    CREATE TABLE IF NOT EXISTS agreement_clauses (
      id TEXT PRIMARY KEY,
      agreement_id TEXT NOT NULL,
      clause_id TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      clause_text TEXT NOT NULL,
      related_rights_id TEXT,
      relevant_parties TEXT,
      review_status TEXT DEFAULT 'pending',
      negotiation_status TEXT DEFAULT 'open',
      approval_status TEXT DEFAULT 'draft',
      version_number INTEGER DEFAULT 1,
      amendment_history TEXT,
      order_index INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (agreement_id) REFERENCES agreements(id) ON DELETE CASCADE
    );

    -- 2. Agreement Execution Signatures
    CREATE TABLE IF NOT EXISTS agreement_signatures (
      id TEXT PRIMARY KEY,
      agreement_id TEXT NOT NULL,
      version_number INTEGER NOT NULL DEFAULT 1,
      signatory_id TEXT NOT NULL,
      signatory_name TEXT NOT NULL,
      signatory_email TEXT NOT NULL,
      signatory_role TEXT NOT NULL,
      consent_confirmed INTEGER NOT NULL DEFAULT 1,
      consent_text TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      signed_at TEXT NOT NULL,
      signature_hash TEXT,
      FOREIGN KEY (agreement_id) REFERENCES agreements(id) ON DELETE CASCADE,
      FOREIGN KEY (signatory_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 3. Distribution Payments & Receivables
    CREATE TABLE IF NOT EXISTS distribution_payments (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      distribution_id TEXT NOT NULL,
      financial_transaction_id TEXT,
      payment_reference TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'INR',
      payment_date TEXT NOT NULL,
      payment_method TEXT,
      payer_name TEXT NOT NULL,
      payment_type TEXT DEFAULT 'cash_receipt',
      notes TEXT,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (distribution_id) REFERENCES distribution_records(id) ON DELETE CASCADE
    );

    -- 4. Rights & Distribution Conflicts
    CREATE TABLE IF NOT EXISTS rights_conflicts (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      distribution_id TEXT NOT NULL,
      conflicting_right_id TEXT,
      conflicting_distribution_id TEXT,
      conflict_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'error',
      explanation TEXT NOT NULL,
      detected_at TEXT NOT NULL,
      resolution_status TEXT DEFAULT 'unresolved',
      resolved_by TEXT,
      resolution_notes TEXT,
      resolved_at TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 5. Persistent Contributor Payout Vouchers
    CREATE TABLE IF NOT EXISTS payout_vouchers (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      contributor_id TEXT NOT NULL,
      contributor_name TEXT NOT NULL,
      contributor_role TEXT NOT NULL,
      related_asset_id TEXT,
      revenue_stream TEXT,
      source_transaction_id TEXT,
      applicable_agreement_id TEXT,
      calculation_basis TEXT NOT NULL,
      gross_entitlement REAL NOT NULL,
      prior_recoupment_deduction REAL DEFAULT 0,
      net_payable_amount REAL NOT NULL,
      currency TEXT DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'CALCULATED',
      payment_reference TEXT,
      payment_method TEXT,
      created_date TEXT NOT NULL,
      approved_date TEXT,
      paid_date TEXT,
      supporting_evidence TEXT,
      notes TEXT,
      idempotency_key TEXT UNIQUE,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 6. Configurable Multi-Tier Recoupment Rules
    CREATE TABLE IF NOT EXISTS recoupment_rules (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 1,
      priority_label TEXT NOT NULL,
      beneficiary_name TEXT NOT NULL,
      beneficiary_user_id TEXT,
      investment_transaction_id TEXT,
      amount_invested_or_owed REAL NOT NULL,
      recoupment_cap REAL,
      applicable_revenue_streams TEXT,
      allocation_percentage REAL NOT NULL DEFAULT 100,
      effective_date TEXT,
      supporting_agreement_id TEXT,
      recouped_amount REAL DEFAULT 0,
      outstanding_balance REAL NOT NULL,
      recoupment_status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 7. Session Token Revocations (Logout & Security Invalidation)
    CREATE TABLE IF NOT EXISTS token_revocations (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      revoked_at TEXT NOT NULL,
      expires_at TEXT
    );

    -- 8. User Blocks & Safety
    CREATE TABLE IF NOT EXISTS user_blocks (
      id TEXT PRIMARY KEY,
      blocker_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(blocker_id, blocked_id)
    );

    -- 9. User Reports & Abuse Moderation
    CREATE TABLE IF NOT EXISTS user_reports (
      id TEXT PRIMARY KEY,
      reporter_id TEXT NOT NULL,
      reported_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT NOT NULL,
      resolved_at TEXT,
      resolved_by TEXT,
      FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (reported_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 10. Project Team Discussions
    CREATE TABLE IF NOT EXISTS project_discussions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT,
      content TEXT NOT NULL,
      category TEXT DEFAULT 'general',
      pinned INTEGER DEFAULT 0,
      parent_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 11. Project Announcements
    CREATE TABLE IF NOT EXISTS project_announcements (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      priority TEXT DEFAULT 'normal',
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 12. Project Email Invitations
    CREATE TABLE IF NOT EXISTS project_invitations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      project_role TEXT,
      contribution_area TEXT,
      status TEXT DEFAULT 'pending',
      invited_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (invited_by) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 13. Production Deliverables & Stage Checklists
    CREATE TABLE IF NOT EXISTS production_deliverables (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'production',
      status TEXT NOT NULL DEFAULT 'pending',
      responsible_person TEXT,
      file_url TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 14. Distribution Submissions & Opportunities
    CREATE TABLE IF NOT EXISTS distribution_submissions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      name TEXT NOT NULL,
      submission_type TEXT NOT NULL DEFAULT 'festival',
      deadline TEXT,
      notification_date TEXT,
      fee REAL DEFAULT 0,
      currency TEXT DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'planned',
      platform_url TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 15. Post-Project Evaluation & Reflection
    CREATE TABLE IF NOT EXISTS project_evaluations (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      objectives_achieved TEXT,
      key_challenges TEXT,
      lessons_learned TEXT,
      unresolved_items TEXT,
      overall_rating TEXT,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (recorded_by) REFERENCES users(id) ON DELETE CASCADE
    );

    -- 16. Custom Open Workspace Items (Docs, Files, Practice Notes, Checklists)
    CREATE TABLE IF NOT EXISTS custom_workspace_items (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      item_type TEXT NOT NULL, -- 'doc', 'file', 'practice_note', 'checklist'
      title TEXT NOT NULL,
      content TEXT,
      file_url TEXT,
      file_type TEXT,
      file_size INTEGER DEFAULT 0,
      tags TEXT,
      color TEXT,
      is_pinned INTEGER DEFAULT 0,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 17. Studio DAW & Creative Suite Projects (Ableton, Logic, FL Studio, Pro Tools, DaVinci, Premiere, etc.)
    CREATE TABLE IF NOT EXISTS studio_daw_sessions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      title TEXT NOT NULL,
      software TEXT NOT NULL, -- 'ableton', 'logic', 'fl_studio', 'pro_tools', 'davinci_resolve', 'premiere_pro', 'after_effects', 'reaper', 'cubase', 'other'
      project_file_name TEXT,
      session_version TEXT DEFAULT 'v1.0',
      storage_type TEXT NOT NULL, -- 'upload', 'cloud_sync', 'local_path'
      storage_url TEXT,
      local_path TEXT,
      cloud_provider TEXT, -- 'blackmagic_cloud', 'frame_io', 'splice', 'dropbox', 'google_drive', 'onedrive', 'other'
      bpm INTEGER,
      key_signature TEXT,
      sample_rate TEXT,
      bit_depth TEXT,
      time_signature TEXT,
      video_resolution TEXT,
      frame_rate TEXT,
      color_space TEXT,
      plugins_used TEXT,
      stems_manifest TEXT,
      checksum_sha256 TEXT,
      backup_status TEXT DEFAULT 'verified',
      rights_asset_id TEXT,
      lead_creative_id TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 18. Automated Slip Sheets & Time-Stamped IP Protection
    CREATE TABLE IF NOT EXISTS ip_slip_sheets (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      serial_number TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      asset_type TEXT NOT NULL,
      source_module TEXT NOT NULL, -- 'rights', 'studio', 'project', 'agreement', 'custom'
      source_record_id TEXT,
      creator_name TEXT NOT NULL,
      creator_role TEXT,
      ownership_percentage REAL DEFAULT 100,
      fingerprint_sha256 TEXT NOT NULL,
      timestamp_iso TEXT NOT NULL,
      timestamp_epoch INTEGER NOT NULL,
      legal_covenant TEXT NOT NULL,
      permitted_uses TEXT, -- JSON array of strings
      territory TEXT DEFAULT 'Worldwide',
      exclusivity TEXT DEFAULT 'exclusive',
      verification_status TEXT DEFAULT 'sealed', -- 'sealed', 'registered', 'revoked'
      file_name TEXT,
      file_size TEXT,
      notes TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    -- 19. Admin Settings (Hashed Admin Passkey)
    CREATE TABLE IF NOT EXISTS admin_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 20. Secure One-Time Password Recovery Requests
    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      provider TEXT DEFAULT 'email', -- 'email', 'google', 'apple'
      status TEXT DEFAULT 'requested', -- 'requested', 'code_issued', 'completed', 'expired'
      reset_code_hash TEXT,
      expires_at TEXT,
      created_at TEXT NOT NULL,
      resolved_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  // Safe incremental migrations for existing databases
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN approval_status TEXT DEFAULT 'approved'");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN verification_status TEXT DEFAULT 'verified'");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN verification_submitted_at TEXT");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN avatar_public INTEGER DEFAULT 1");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN id_document_url TEXT");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN id_document_type TEXT");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN id_verification_status TEXT DEFAULT 'unverified'");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN portfolio_url TEXT");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN offerings TEXT");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN rejection_reason TEXT");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN reviewed_at TEXT");
  } catch {}
  try {
    db.exec("ALTER TABLE profiles ADD COLUMN reviewed_by TEXT");
  } catch {}

  // 00. PROJECT Root Migrations
  try { db.exec("ALTER TABLE projects ADD COLUMN statement TEXT"); } catch {}
  try { db.exec("ALTER TABLE projects ADD COLUMN intent TEXT"); } catch {}
  try { db.exec("ALTER TABLE projects ADD COLUMN format TEXT"); } catch {}
  try { db.exec("ALTER TABLE projects ADD COLUMN expected_outputs TEXT"); } catch {}
  try { db.exec("ALTER TABLE projects ADD COLUMN project_owner TEXT"); } catch {}

  // 01. CREW Migrations (Separating Role & Contribution)
  try { db.exec("ALTER TABLE project_members ADD COLUMN project_role TEXT"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN contribution TEXT"); } catch {}

  // 02. RIGHTS Ledger Migrations
  try { db.exec("ALTER TABLE rights ADD COLUMN asset_name TEXT DEFAULT 'Project IP'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN asset_type TEXT DEFAULT 'Creative Asset'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN permissions TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN territory TEXT DEFAULT 'Worldwide'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN duration TEXT DEFAULT 'Perpetual'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN exclusivity TEXT DEFAULT 'non-exclusive'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN restrictions TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN approval_requirements TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN revenue_splits TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN status TEXT DEFAULT 'active'"); } catch {}

  // 08. MONEY Waterfall & Recoupment Migrations
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN is_approved INTEGER DEFAULT 1"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN is_recoupable INTEGER DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN recouped_amount REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN deduction_amount REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN recipient_name TEXT"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN status TEXT DEFAULT 'approved'"); } catch {}

  // 09. DISTRIBUTION Rights Cross-Check Migrations
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN asset_id TEXT"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN licensee TEXT"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN duration TEXT"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN fee REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN exclusivity TEXT DEFAULT 'non-exclusive'"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN approval_status TEXT DEFAULT 'approved'"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN agreement_ref TEXT"); } catch {}

  // 06. CAPTURE Conversion Migrations
  try { db.exec("ALTER TABLE captures ADD COLUMN converted_to TEXT"); } catch {}
  try { db.exec("ALTER TABLE captures ADD COLUMN converted_id TEXT"); } catch {}

  // 07. MILESTONES Approvals & Responsibles Migrations
  try { db.exec("ALTER TABLE milestones ADD COLUMN responsible_person TEXT"); } catch {}
  try { db.exec("ALTER TABLE milestones ADD COLUMN approval_state TEXT"); } catch {}

  // Workspaces & Projects
  try { db.exec("ALTER TABLE workspaces ADD COLUMN description TEXT"); } catch {}
  try { db.exec("ALTER TABLE workspaces ADD COLUMN pin_hash TEXT"); } catch {}
  try { db.exec("ALTER TABLE workspaces ADD COLUMN is_locked INTEGER DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE workspaces ADD COLUMN sensitive_lock_enabled INTEGER DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE workspaces ADD COLUMN sensitive_pin_hash TEXT"); } catch {}
  try { db.exec("ALTER TABLE projects ADD COLUMN workspace_id TEXT"); } catch {}

  // Rights History
  try { db.exec("ALTER TABLE rights_history ADD COLUMN version INTEGER DEFAULT 1"); } catch {}
  try { db.exec("ALTER TABLE rights_history ADD COLUMN changes_summary TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights_history ADD COLUMN timestamp TEXT"); } catch {}

  // 01. CREW
  try { db.exec("ALTER TABLE project_members ADD COLUMN responsibilities TEXT"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN status TEXT DEFAULT 'active'"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN notes TEXT"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN ownership_percentage REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN distribution_percentage REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN agreement_status TEXT DEFAULT 'pending'"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN credit_title TEXT"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 02. RIGHTS
  try { db.exec("ALTER TABLE rights ADD COLUMN work_title TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN contribution_type TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN creator TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN rights_holder TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN revenue_share_percentage REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN license_type TEXT DEFAULT 'Project-exclusive'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN license_duration TEXT DEFAULT 'Perpetual'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN usage_rights TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN effective_date TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN expiration_date TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 03. AGREEMENT
  try { db.exec("ALTER TABLE agreements ADD COLUMN parties TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN rights_covered TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN ownership_terms TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN revenue_terms TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN expiry_date TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN attached_document_url TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN notes TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 04. BUILD
  try { db.exec("ALTER TABLE workspace_tasks ADD COLUMN milestone_id TEXT"); } catch {}
  try { db.exec("ALTER TABLE workspace_tasks ADD COLUMN category TEXT"); } catch {}
  try { db.exec("ALTER TABLE workspace_tasks ADD COLUMN notes TEXT"); } catch {}
  try { db.exec("ALTER TABLE workspace_tasks ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 05. CAPTURE
  try { db.exec("ALTER TABLE captures ADD COLUMN attachments TEXT"); } catch {}
  try { db.exec("ALTER TABLE captures ADD COLUMN references_list TEXT"); } catch {}
  try { db.exec("ALTER TABLE captures ADD COLUMN last_edited_at TEXT"); } catch {}
  try { db.exec("ALTER TABLE captures ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 06. STUDIO
  try { db.exec("ALTER TABLE studio_assets ADD COLUMN tags TEXT"); } catch {}
  try { db.exec("ALTER TABLE studio_assets ADD COLUMN version TEXT DEFAULT 'v1.0'"); } catch {}
  try { db.exec("ALTER TABLE studio_assets ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 07. MILESTONES
  try { db.exec("ALTER TABLE milestones ADD COLUMN deliverable TEXT"); } catch {}
  try { db.exec("ALTER TABLE milestones ADD COLUMN assigned_to TEXT"); } catch {}
  try { db.exec("ALTER TABLE milestones ADD COLUMN notes TEXT"); } catch {}
  try { db.exec("ALTER TABLE milestones ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 08. MONEY
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN recipient_user_id TEXT"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN receipt_url TEXT"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 09. DISTRIBUTION
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN license_type TEXT"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN license_duration TEXT"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN audience_reach TEXT"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN revenue_generated REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE distribution_records ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 10. CREDITS
  try { db.exec("ALTER TABLE credits ADD COLUMN credit_type TEXT DEFAULT 'Core Contributor'"); } catch {}
  try { db.exec("ALTER TABLE credits ADD COLUMN display_name TEXT"); } catch {}
  try { db.exec("ALTER TABLE credits ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // Workspace Expansion Migrations
  try { db.exec("ALTER TABLE workspace_tasks ADD COLUMN subtasks TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN ip_classification TEXT DEFAULT 'new_material'"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN source_attribution TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN external_license_url TEXT"); } catch {}
  try { db.exec("ALTER TABLE rights ADD COLUMN license_expiry_date TEXT"); } catch {}
  try { db.exec("ALTER TABLE agreements ADD COLUMN template_type TEXT"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN estimated_amount REAL"); } catch {}
  try { db.exec("ALTER TABLE financial_transactions ADD COLUMN vendor_name TEXT"); } catch {}
  try { db.exec("ALTER TABLE project_members ADD COLUMN availability_status TEXT DEFAULT 'active'"); } catch {}
  try { db.exec("ALTER TABLE projects ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 11. OUTCOME
  try { db.exec("ALTER TABLE outcomes ADD COLUMN audience_reach TEXT"); } catch {}
  try { db.exec("ALTER TABLE outcomes ADD COLUMN revenue_generated REAL DEFAULT 0"); } catch {}
  try { db.exec("ALTER TABLE outcomes ADD COLUMN awards TEXT"); } catch {}
  try { db.exec("ALTER TABLE outcomes ADD COLUMN festival_selections TEXT"); } catch {}
  try { db.exec("ALTER TABLE outcomes ADD COLUMN press_mentions TEXT"); } catch {}
  try { db.exec("ALTER TABLE outcomes ADD COLUMN lessons_learned TEXT"); } catch {}
  try { db.exec("ALTER TABLE outcomes ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // 12. MEMORY
  try { db.exec("ALTER TABLE project_memory ADD COLUMN source_module TEXT"); } catch {}
  try { db.exec("ALTER TABLE project_memory ADD COLUMN is_archived INTEGER DEFAULT 0"); } catch {}

  // ========================================================
  // PRE-LAUNCH ENTERPRISE ENHANCEMENT: STAGE 1 INCREMENTAL MIGRATIONS
  // ========================================================
  function safeAddColumn(tableName: string, columnName: string, columnDef: string) {
    try {
      db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
    } catch (err: any) {
      if (!err.message?.includes('duplicate column name')) {
        console.error(`[DB MIGRATION WARNING] Failed to add column ${columnName} to ${tableName}:`, err.message || err);
      }
    }
  }

  // 02. RIGHTS Enhanced Migrations
  safeAddColumn('rights', 'asset_id', 'TEXT');
  safeAddColumn('rights', 'classification', "TEXT DEFAULT 'other_asset'");
  safeAddColumn('rights', 'is_background_ip', 'INTEGER DEFAULT 0');
  safeAddColumn('rights', 'contractual_status', "TEXT DEFAULT 'unconfirmed'");
  safeAddColumn('rights', 'confirmed_agreement_id', 'TEXT');
  safeAddColumn('rights', 'confirmed_at', 'TEXT');
  safeAddColumn('rights', 'approved_by', 'TEXT');
  safeAddColumn('rights', 'approved_at', 'TEXT');
  safeAddColumn('rights', 'rights_type', "TEXT DEFAULT 'ownership'");

  // 03. AGREEMENTS Structured Covenants Migrations
  safeAddColumn('agreements', 'agreement_type', "TEXT DEFAULT 'covenant'");
  safeAddColumn('agreements', 'version_number', 'INTEGER DEFAULT 1');
  safeAddColumn('agreements', 'parent_agreement_id', 'TEXT');
  safeAddColumn('agreements', 'execution_status', "TEXT DEFAULT 'draft'");
  safeAddColumn('agreements', 'executed_at', 'TEXT');
  safeAddColumn('agreements', 'execution_evidence', 'TEXT');
  safeAddColumn('agreements', 'termination_reason', 'TEXT');
  safeAddColumn('agreements', 'amendment_notes', 'TEXT');

  // 08. MONEY & TRANSACTIONS Linkage Migrations
  safeAddColumn('financial_transactions', 'distribution_id', 'TEXT');
  safeAddColumn('financial_transactions', 'payout_voucher_id', 'TEXT');
  safeAddColumn('financial_transactions', 'recoupment_rule_id', 'TEXT');
  safeAddColumn('financial_transactions', 'recoupment_priority', 'INTEGER');

  // 09. DISTRIBUTION Commercial Licensing Migrations
  safeAddColumn('distribution_records', 'commercial_offer_status', "TEXT DEFAULT 'proposed'");
  safeAddColumn('distribution_records', 'licence_fee_agreed', 'REAL DEFAULT 0');
  safeAddColumn('distribution_records', 'distribution_mandate_id', 'TEXT');
  safeAddColumn('distribution_records', 'rights_records_authorised', 'TEXT');
  safeAddColumn('distribution_records', 'expected_payment_date', 'TEXT');
  safeAddColumn('distribution_records', 'payment_tracking_status', "TEXT DEFAULT 'pending'");
  safeAddColumn('distribution_records', 'total_received_amount', 'REAL DEFAULT 0');
  safeAddColumn('distribution_records', 'outstanding_balance', 'REAL DEFAULT 0');
  safeAddColumn('distribution_records', 'media_exploitation_types', 'TEXT');
  safeAddColumn('distribution_records', 'reserved_rights_notes', 'TEXT');
  safeAddColumn('distribution_records', 'sublicensing_permitted', 'INTEGER DEFAULT 0');

  // 06. STUDIO Deliverables & Master Asset Clearance Migrations
  safeAddColumn('studio_assets', 'classification', "TEXT DEFAULT 'document'");
  safeAddColumn('studio_assets', 'supporting_licence_id', 'TEXT');
  safeAddColumn('studio_assets', 'clearance_status', "TEXT DEFAULT 'pending'");
  safeAddColumn('studio_assets', 'technical_format', 'TEXT');
  safeAddColumn('studio_assets', 'technical_specifications', 'TEXT');
  safeAddColumn('studio_assets', 'distribution_eligible', 'INTEGER DEFAULT 0');
  safeAddColumn('studio_assets', 'verification_checklist', 'TEXT');

  // 16. Custom Open Workspace Items Table (Safe Check)
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS custom_workspace_items (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        item_type TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT,
        file_url TEXT,
        file_type TEXT,
        file_size INTEGER DEFAULT 0,
        tags TEXT,
        color TEXT,
        is_pinned INTEGER DEFAULT 0,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );
    `);
  } catch {}

  // 18. Automated Slip Sheets Safe Migration
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ip_slip_sheets (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        serial_number TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        asset_type TEXT NOT NULL,
        source_module TEXT NOT NULL,
        source_record_id TEXT,
        creator_name TEXT NOT NULL,
        creator_role TEXT,
        ownership_percentage REAL DEFAULT 100,
        fingerprint_sha256 TEXT NOT NULL,
        timestamp_iso TEXT NOT NULL,
        timestamp_epoch INTEGER NOT NULL,
        legal_covenant TEXT NOT NULL,
        permitted_uses TEXT,
        territory TEXT DEFAULT 'Worldwide',
        exclusivity TEXT DEFAULT 'exclusive',
        verification_status TEXT DEFAULT 'sealed',
        file_name TEXT,
        file_size TEXT,
        notes TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );
    `);
  } catch {}

  // 17. Studio DAW Sessions Safe Migration
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS studio_daw_sessions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        software TEXT NOT NULL,
        project_file_name TEXT,
        session_version TEXT DEFAULT 'v1.0',
        storage_type TEXT NOT NULL,
        storage_url TEXT,
        local_path TEXT,
        cloud_provider TEXT,
        bpm INTEGER,
        key_signature TEXT,
        sample_rate TEXT,
        bit_depth TEXT,
        time_signature TEXT,
        video_resolution TEXT,
        frame_rate TEXT,
        color_space TEXT,
        plugins_used TEXT,
        stems_manifest TEXT,
        checksum_sha256 TEXT,
        backup_status TEXT DEFAULT 'verified',
        rights_asset_id TEXT,
        lead_creative_id TEXT,
        notes TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );
    `);
  } catch {}

  // 18. Automated Slip Sheets Safe Migration
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS ip_slip_sheets (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        serial_number TEXT UNIQUE NOT NULL,
        title TEXT NOT NULL,
        asset_type TEXT NOT NULL,
        source_module TEXT NOT NULL,
        source_record_id TEXT,
        creator_name TEXT NOT NULL,
        creator_role TEXT,
        ownership_percentage REAL DEFAULT 100,
        fingerprint_sha256 TEXT NOT NULL,
        timestamp_iso TEXT NOT NULL,
        timestamp_epoch INTEGER NOT NULL,
        legal_covenant TEXT NOT NULL,
        permitted_uses TEXT,
        territory TEXT DEFAULT 'Worldwide',
        exclusivity TEXT DEFAULT 'exclusive',
        verification_status TEXT DEFAULT 'sealed',
        file_name TEXT,
        file_size TEXT,
        notes TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );
    `);
  } catch {}

  // In production database, purge fake demo users only if real registered members exist
  if (!isTestRun) {
    try {
      const realUsersCount = (db.prepare("SELECT count(*) as count FROM users WHERE email NOT LIKE '%@windervale.art'").get() as any)?.count || 0;
      if (realUsersCount > 0) {
        db.exec("DELETE FROM users WHERE id IN ('u-maya', 'u-julian', 'u-soraya', 'u-elena', 'u-tariq', 'u-theo', 'u-arjun', 'u-sara', 'u-david', 'u-zeinab') OR email LIKE '%@windervale.art'");
        db.exec("DELETE FROM projects WHERE id IN ('proj-dissolve', 'proj-resonance', 'proj-nocturne')");
      }
    } catch (e) {
      console.error('Error cleaning demo fixtures:', e);
    }
  }

  try {
    seedData();
  } catch (e) {
    console.error('[WINDERVALE WARNING] Non-fatal error during seedData:', e);
  }

  // Ensure initial IP slip sheets exist for demo project
  try {
    const projExists = db.prepare('SELECT id FROM projects WHERE id = ?').get('proj-dissolve');
    if (projExists) {
      const existingSlips = (db.prepare('SELECT count(*) as count FROM ip_slip_sheets WHERE project_id = ?').get('proj-dissolve') as any)?.count || 0;
      if (existingSlips === 0) {
        seedDefaultSlipSheets('proj-dissolve');
      }
    }
  } catch {}
}

export function seedDefaultSlipSheets(projId = 'proj-dissolve') {
  try {
    const insertSlipSheet = db.prepare(`
      INSERT OR REPLACE INTO ip_slip_sheets (
        id, project_id, serial_number, title, asset_type, source_module, source_record_id,
        creator_name, creator_role, ownership_percentage, fingerprint_sha256,
        timestamp_iso, timestamp_epoch, legal_covenant, permitted_uses, territory,
        exclusivity, verification_status, file_name, file_size, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertSlipSheet.run(
      'slip-1',
      projId,
      'WV-SLIP-2026-9A4B-8812',
      'The Dissolve - Shooting Screenplay & Director Treatment (Draft 4.2)',
      'Script / Screenplay',
      'rights',
      'r-1',
      'Maya Rao',
      'Director / Writer',
      45.0,
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      '2026-09-02T10:15:00.000Z',
      1788344100000,
      'This document certifies that the creative work described herein was formally deposited, registered, and cryptographically fingerprinted in the Windervale Creative OS project registry. The creator reserves all moral and statutory rights under international copyright agreements (Berne Convention, WIPO Copyright Treaty). Unauthorized reproduction, adaptation, distribution, AI model ingestion, or unlicensed exploitation is strictly prohibited without prior written covenant.',
      JSON.stringify(['reproduce', 'adapt', 'exhibit', 'monetize']),
      'Worldwide',
      'exclusive',
      'sealed',
      'The_Dissolve_Screenplay_v4.2.pdf',
      '1.8 MB',
      'Official locked shooting screenplay deposited prior to 16mm camera production.',
      'u-maya',
      '2026-09-02T10:15:00.000Z',
      '2026-09-02T10:15:00.000Z'
    );

    insertSlipSheet.run(
      'slip-2',
      projId,
      'WV-SLIP-2026-72C1-4D90',
      'The Dissolve - Original 16mm Analog Film Score & 24-Bit Stems',
      'Master Recording',
      'studio',
      'r-2',
      'Arjun Mehta',
      'Sound Designer & Composer',
      25.0,
      '9f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069',
      '2026-09-04T14:30:00.000Z',
      1788532200000,
      'This document certifies that the master sound recording and musical score described herein were deposited and fingerprinted in the Windervale OS. The composer retains all mechanical, synchronization, and publishing ownership shares.',
      JSON.stringify(['sync', 'distribute', 'license', 'monetize']),
      'Worldwide',
      'exclusive',
      'sealed',
      'The_Dissolve_Score_24Bit_Stems.zip',
      '420 MB',
      '24-Bit 96kHz multitrack stems and master audio recordings captured in Rajasthan.',
      'u-arjun',
      '2026-09-04T14:30:00.000Z',
      '2026-09-04T14:30:00.000Z'
    );

    insertSlipSheet.run(
      'slip-3',
      projId,
      'WV-SLIP-2026-33E5-BF14',
      '16mm Kodak Vision3 Celluloid Camera Negatives & Lab Prints',
      'Footage / Film Print',
      'rights',
      'r-3',
      'Sara Khan',
      'Director of Photography',
      20.0,
      'c5d2e3f4a1b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4',
      '2026-09-05T09:45:00.000Z',
      1788601500000,
      'This document certifies the physical deposit and digital registration of raw 16mm celluloid negative camera rolls and laboratory optical prints.',
      JSON.stringify(['exhibit', 'reproduce', 'distribute']),
      'Worldwide',
      'exclusive',
      'sealed',
      'Rolls_01_to_12_KodakVision3_CanisterLog.pdf',
      '4.2 MB',
      'Original camera canister negative manifests with laboratory timing certificates.',
      'u-sara',
      '2026-09-05T09:45:00.000Z',
      '2026-09-05T09:45:00.000Z'
    );
  } catch (e) {
    console.error('Error seeding default slip sheets:', e);
  }
}

function seedData() {
  // Check if legal documents exist
  const existingDocs = db.prepare('SELECT count(*) as count FROM legal_documents').get() as { count: number };
  if (existingDocs.count === 0) {
    const insertDoc = db.prepare(`
      INSERT OR REPLACE INTO legal_documents (id, doc_type, version, title, content, effective_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertDoc.run(
      'doc-terms-1',
      'terms',
      '1.0',
      'Windervale Terms of Service',
      '# Windervale Terms of Service\n\n**Version 1.0  -  Effective September 2026**\n\nWindervale is an autonomous operating environment built for independent and underrepresented creators. By entering, creating, or collaborating on Windervale, you agree to treat collaborations with integrity.\n\n### 1. Creative Autonomy\nYou retain all rights, title, and ownership of original works created by you. Windervale claims no intellectual property rights over user creations.\n\n### 2. Collaboration and Project Integrity\nProject agreements and rights records created in Windervale serve as structured documentation of creative consensus. While designed to foster transparency, they do not replace formal legal counsel where jurisdictional registration is required.\n\n### 3. Conduct & Mutual Respect\nHarassment, exploitation, wage theft, uncredited appropriation, and bad-faith disruption are strictly prohibited.\n\n### 4. Account Termination\nYou may delete your account and associated data at any time.',
      '2026-09-01'
    );

    insertDoc.run(
      'doc-privacy-1',
      'privacy',
      '1.0',
      'Windervale Privacy Policy',
      '# Windervale Privacy Policy\n\n**Version 1.0  -  Effective September 2026**\n\nWe respect the confidentiality of the creative process.\n\n### 1. Data Collection\nWe collect only information essential to project operation and creative discovery: your account credentials, creative dossier, explicit project collaborations, and communication records.\n\n### 2. Private Workspaces\nWorkspace files, decision logs, financial records, and scratchpad captures are restricted strictly to authorized project members. We do not sell, scrape, or index your private project workspaces.\n\n### 3. Human Map Geolocation\nYour location coordinates on the Human Map are generalized to preserve privacy and can be disabled or modified in your Privacy Settings at any time.',
      '2026-09-01'
    );

    insertDoc.run(
      'doc-guidelines-1',
      'guidelines',
      '1.0',
      'Windervale Community Guidelines',
      '# Windervale Community Guidelines\n\n**Version 1.0  -  Effective September 2026**\n\nWindervale is governed by the ethos: **Find people worth making things with.**\n\n- **Credit Honestly**: Document every contribution accurately in the project credits.\n- **Establish Rights Early**: Use the Rights and Agreement modules before production starts.\n- **Honour Agreements**: Adhere to shared timelines and financial commitments.\n- **Protect Creative Vulnerability**: Scratchpads and works-in-progress are fragile. Respect the safety of private workspaces.',
      '2026-09-01'
    );
  }

  // Only auto-seed fixture accounts during automated test runs (never resurrect demo profiles in production)
  if (isTestRun) {
    const existingUsers = db.prepare('SELECT count(*) as count FROM users').get() as { count: number };
    if (existingUsers.count === 0) {
      seedTestFixtures();
    }
  }
  restoreRegisteredUsers();
}

const REPO_BACKUP_FILE = path.resolve(__dirname, 'registered_users_backup.json');
const BACKUP_FILE = PERSISTENT_DATA_DIR
  ? path.join(PERSISTENT_DATA_DIR, 'registered_users_backup.json')
  : REPO_BACKUP_FILE;

export function backupRegisteredUsers() {
  try {
    const users = db.prepare("SELECT * FROM users WHERE role != 'admin'").all();
    const profiles = db.prepare('SELECT * FROM profiles').all();
    const acceptances = db.prepare('SELECT * FROM legal_acceptances').all();
    fs.writeFileSync(BACKUP_FILE, JSON.stringify({ users, profiles, acceptances }, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to backup registered users:', err);
  }
}

export function restoreRegisteredUsers() {
  try {
    const sourceFile = fs.existsSync(BACKUP_FILE)
      ? BACKUP_FILE
      : (fs.existsSync(REPO_BACKUP_FILE) ? REPO_BACKUP_FILE : null);
    if (!sourceFile) return;
    const raw = fs.readFileSync(sourceFile, 'utf8');
    const data = JSON.parse(raw);
    if (!data.users || !Array.isArray(data.users)) return;

    for (const u of data.users) {
      const exists = db.prepare('SELECT id FROM users WHERE id = ? OR email = ?').get(u.id, u.email);
      if (!exists) {
        db.prepare(`
          INSERT INTO users (id, email, password_hash, name, role, email_verified, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(u.id, u.email, u.password_hash, u.name, u.role, u.email_verified || 1, u.created_at, u.updated_at);
      }
    }

    if (data.profiles && Array.isArray(data.profiles)) {
      for (const p of data.profiles) {
        const exists = db.prepare('SELECT user_id FROM profiles WHERE user_id = ?').get(p.user_id);
        if (!exists) {
          db.prepare(`
            INSERT INTO profiles (
              user_id, display_name, handle, avatar_url, location, country,
              latitude, longitude, bio, disciplines, roles_list, practices,
              interests, selected_works, external_links, availability,
              collaboration_interests, visibility, location_visibility, updated_at,
              id_document_url, id_document_type, id_verification_status, approval_status,
              verification_status, reviewed_at, reviewed_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            p.user_id, p.display_name, p.handle, p.avatar_url, p.location, p.country,
            p.latitude, p.longitude, p.bio, p.disciplines, p.roles_list, p.practices,
            p.interests, p.selected_works, p.external_links, p.availability,
            p.collaboration_interests, p.visibility, p.location_visibility, p.updated_at,
            p.id_document_url, p.id_document_type, p.id_verification_status, p.approval_status || 'approved',
            p.verification_status || 'verified', p.reviewed_at, p.reviewed_by
          );
        } else {
          db.prepare(`
            UPDATE profiles SET
              approval_status = COALESCE(?, approval_status),
              verification_status = COALESCE(?, verification_status),
              id_verification_status = COALESCE(?, id_verification_status)
            WHERE user_id = ?
          `).run(p.approval_status, p.verification_status, p.id_verification_status, p.user_id);
        }
      }
    }
  } catch (err) {
    console.error('Failed to restore registered users:', err);
  }
}

// -------------------------------------------------------------
// SESSION MANAGEMENT: TOKEN REVOCATION (LOGOUT & BLACKLIST)
// -------------------------------------------------------------

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function revokeToken(token: string, userId: string, expiresAt?: string): void {
  try {
    const tokenHash = hashToken(token);
    const now = new Date().toISOString();
    db.prepare(`
      INSERT OR REPLACE INTO token_revocations (token_hash, user_id, revoked_at, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(tokenHash, userId, now, expiresAt || null);
  } catch (err) {
    console.error('Failed to revoke session token:', err);
  }
}

export function isTokenRevoked(token: string): boolean {
  try {
    const tokenHash = hashToken(token);
    const record = db.prepare('SELECT token_hash FROM token_revocations WHERE token_hash = ?').get(tokenHash);
    return !!record;
  } catch (err) {
    return false;
  }
}

// -------------------------------------------------------------
// ENTERPRISE DATABASE BACKUP & RESTORATION (ALL WORKSPACES & MODULES)
// -------------------------------------------------------------

const BACKUP_DIR = PERSISTENT_DATA_DIR
  ? path.join(PERSISTENT_DATA_DIR, 'backups')
  : path.resolve(__dirname, 'backups');
if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

export const ALL_DATABASE_TABLES = [
  'users',
  'profiles',
  'legal_acceptances',
  'workspaces',
  'workspace_members',
  'projects',
  'project_members',
  'workspace_tasks',
  'captures',
  'studio_assets',
  'milestones',
  'project_memory',
  'decisions',
  'rights',
  'agreements',
  'financial_transactions',
  'distribution_records',
  'credits',
  'outcomes',
  'agreement_clauses',
  'agreement_signatures',
  'distribution_payments',
  'rights_conflicts',
  'payout_vouchers',
  'recoupment_rules',
  'notifications',
  'library_essays',
  'funding_opportunities',
  'workspace_activity',
  'user_blocks',
  'user_reports',
  'project_discussions',
  'studio_daw_sessions',
  'ip_slip_sheets',
  'admin_settings'
];

/**
 * Creates a complete JSON snapshot of all database tables.
 */
export function exportFullDatabaseJson(customPath?: string): { success: boolean; path: string; counts: Record<string, number> } {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const targetPath = customPath || path.join(BACKUP_DIR, `windervale_complete_backup_${timestamp}.json`);
  const counts: Record<string, number> = {};
  const backupData: Record<string, any[]> = {};

  try {
    for (const table of ALL_DATABASE_TABLES) {
      try {
        const rows = db.prepare(`SELECT * FROM ${table}`).all();
        backupData[table] = rows;
        counts[table] = rows.length;
      } catch {
        backupData[table] = [];
        counts[table] = 0;
      }
    }

    fs.writeFileSync(targetPath, JSON.stringify({
      schema_version: '2.0.0',
      created_at: new Date().toISOString(),
      counts,
      tables: backupData
    }, null, 2), 'utf8');

    // Also update a canonical latest snapshot
    const latestPath = path.join(BACKUP_DIR, 'windervale_latest_snapshot.json');
    fs.copyFileSync(targetPath, latestPath);

    return { success: true, path: targetPath, counts };
  } catch (err: any) {
    console.error('Failed to export complete database snapshot:', err);
    return { success: false, path: '', counts };
  }
}

/**
 * Restores all database tables from a JSON snapshot.
 */
export function restoreFullDatabaseJson(jsonPath?: string): { success: boolean; restoredCounts: Record<string, number> } {
  const resolvedBackupRoot = path.resolve(BACKUP_DIR);
  let targetPath = path.join(resolvedBackupRoot, 'windervale_latest_snapshot.json');
  if (jsonPath) {
    const candidate = path.resolve(jsonPath);
    // Strict path containment: only allow files strictly inside BACKUP_DIR
    if (!candidate.startsWith(resolvedBackupRoot + path.sep)) {
      console.error('[SECURITY] Blocked database restore attempt outside BACKUP_DIR:', jsonPath);
      return { success: false, restoredCounts: {} };
    }
    targetPath = candidate;
  }
  const restoredCounts: Record<string, number> = {};

  if (!fs.existsSync(targetPath)) {
    return { success: false, restoredCounts };
  }

  try {
    const raw = fs.readFileSync(targetPath, 'utf8');
    const snapshot = JSON.parse(raw);
    const tables = snapshot.tables;

    if (!tables) {
      return { success: false, restoredCounts };
    }

    // Allowlist only actual existing SQLite tables and safe identifier column names
    const validTables = new Set(
      (db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[])
        .map(t => t.name)
    );
    const safeIdentifier = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

    const tx = db.transaction(() => {
      for (const [tableName, rows] of Object.entries(tables)) {
        if (!validTables.has(tableName)) continue;
        if (!Array.isArray(rows) || rows.length === 0) continue;

        let insertedCount = 0;
        for (const row of rows) {
          const keys = Object.keys(row).filter(k => safeIdentifier.test(k));
          if (keys.length === 0) continue;

          const placeholders = keys.map(() => '?').join(', ');
          const columns = keys.join(', ');
          const values = keys.map(k => (row as any)[k]);

          try {
            db.prepare(`
              INSERT OR REPLACE INTO ${tableName} (${columns})
              VALUES (${placeholders})
            `).run(...values);
            insertedCount++;
          } catch (rowErr) {
            // Ignore individual conflict
          }
        }
        restoredCounts[tableName] = insertedCount;
      }
    });

    tx();
    return { success: true, restoredCounts };
  } catch (err: any) {
    console.error('Failed to restore complete database snapshot:', err);
    return { success: false, restoredCounts };
  }
}

/**
 * Creates a binary SQLite snapshot via native better-sqlite3 backup API.
 */
export async function backupFullDatabaseBinary(customPath?: string): Promise<{ success: boolean; path: string }> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const targetPath = customPath || path.join(BACKUP_DIR, `windervale_${timestamp}.db.bak`);

  try {
    await db.backup(targetPath);
    return { success: true, path: targetPath };
  } catch (err: any) {
    console.error('Failed binary SQLite backup:', err);
    return { success: false, path: '' };
  }
}

export function seedTestFixtures() {
  try {
    // Check if test users exist
    const existingUsers = db.prepare('SELECT count(*) as count FROM users').get() as { count: number };
    if (existingUsers.count === 0) {
      const salt = bcrypt.genSaltSync(10);
      const hash = bcrypt.hashSync('windervale2026', salt);
      const now = new Date().toISOString();

      const insertUser = db.prepare(`
        INSERT OR REPLACE INTO users (id, email, password_hash, name, role, email_verified, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const insertProfile = db.prepare(`
        INSERT OR REPLACE INTO profiles (
          user_id, display_name, handle, avatar_url, location, country,
          latitude, longitude, bio, disciplines, roles_list, practices,
          interests, selected_works, external_links, availability,
          collaboration_interests, visibility, location_visibility, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const insertAcceptance = db.prepare(`
        INSERT OR REPLACE INTO legal_acceptances (id, user_id, doc_type, doc_version, accepted_at, status, ip_hint)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

    // 1. Maya Rao (Lead Filmmaker & Director)
    insertUser.run('u-maya', 'maya@windervale.art', hash, 'Maya Rao', 'creative', 1, now, now);
    insertProfile.run(
      'u-maya',
      'Maya Rao',
      'mayarao',
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      'Mumbai / Berlin',
      'India',
      19.0760,
      72.8777,
      'Director and moving-image artist investigating post-industrial spaces, oral histories, and celluloid memory.',
      JSON.stringify(['Filmmaker', 'Director', 'Visual Artist']),
      JSON.stringify(['Director', 'Cinematographer', 'Writer']),
      JSON.stringify(['16mm Film', 'Observational Documentary', 'Archival Research']),
      JSON.stringify(['Slow Cinema', 'Maritime Histories', 'Analogue Grain', 'Sound Design']),
      JSON.stringify([
        { title: 'The Tide Recedes (16mm)', year: '2025', role: 'Director / Editor', description: 'Screened at Oberhausen & Yamagata.', link: 'https://vimeo.com' },
        { title: 'Chamber of Shadows', year: '2023', role: 'Director', description: 'Two-channel video installation at Kochi-Muziris Biennale.', link: 'https://vimeo.com' }
      ]),
      JSON.stringify([
        { platform: 'Portfolio', url: 'https://mayarao.studio' },
        { platform: 'Vimeo', url: 'https://vimeo.com/mayarao' }
      ]),
      'Available for projects',
      'Seeking analogue sound designers and film score composers for a docu-fiction hybrid feature.',
      'public',
      1,
      now
    );
    insertAcceptance.run('acc-1', 'u-maya', 'terms', '1.0', now, 'accepted', '127.0.0.1');
    insertAcceptance.run('acc-2', 'u-maya', 'privacy', '1.0', now, 'accepted', '127.0.0.1');
    insertAcceptance.run('acc-3', 'u-maya', 'guidelines', '1.0', now, 'accepted', '127.0.0.1');

    // 2. Arjun Mehta (Sound Designer & Electronic Musician)
    insertUser.run('u-arjun', 'arjun@windervale.art', hash, 'Arjun Mehta', 'creative', 1, now, now);
    insertProfile.run(
      'u-arjun',
      'Arjun Mehta',
      'arjun_audio',
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
      'Bangalore',
      'India',
      12.9716,
      77.5946,
      'Electroacoustic composer, field recordist, and foley architect. Building tactile soundscapes from contact microphones and tape loops.',
      JSON.stringify(['Musician', 'Sound Artist', 'Producer']),
      JSON.stringify(['Sound Designer', 'Composer', 'Foley Artist']),
      JSON.stringify(['Field Recording', 'Modular Synthesis', 'Reel-to-Reel Tape']),
      JSON.stringify(['Acoustic Ecology', 'Concrete Poetry', 'Sub-bass Frequencies']),
      JSON.stringify([
        { title: 'Hydrophonic Currents', year: '2025', role: 'Composer', description: 'Submerged field recordings published on Subtext.', link: 'https://bandcamp.com' },
        { title: 'Echoes of the Mill', year: '2024', role: 'Sound Designer', description: 'Awarded Best Sound at Mumbai Film Festival.', link: 'https://bandcamp.com' }
      ]),
      JSON.stringify([
        { platform: 'Bandcamp', url: 'https://arjunmehta.bandcamp.com' }
      ]),
      'Available for projects',
      'Eager to collaborate with experimental cinematographers and theatre directors.',
      'public',
      1,
      now
    );
    insertAcceptance.run('acc-4', 'u-arjun', 'terms', '1.0', now, 'accepted', '127.0.0.1');
    insertAcceptance.run('acc-5', 'u-arjun', 'privacy', '1.0', now, 'accepted', '127.0.0.1');
    insertAcceptance.run('acc-6', 'u-arjun', 'guidelines', '1.0', now, 'accepted', '127.0.0.1');

    // 3. Sara Khan (Cinematographer & Photographer)
    insertUser.run('u-sara', 'sara@windervale.art', hash, 'Sara Khan', 'creative', 1, now, now);
    insertProfile.run(
      'u-sara',
      'Sara Khan',
      'sarakhan_dp',
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
      'Delhi / London',
      'India',
      28.6139,
      77.2090,
      'Cinematographer shooting narrative feature films and medium-format photo essays exploring borderlands, migration, and quiet moments.',
      JSON.stringify(['Photographer', 'Filmmaker', 'Editor']),
      JSON.stringify(['Director of Photography', 'Colorist', 'Photojournalist']),
      JSON.stringify(['35mm Anamorphic', 'Natural Light', 'Darkroom Printing']),
      JSON.stringify(['Post-Colonial Architecture', 'Tectonic Shadows', 'Slow Movement']),
      JSON.stringify([
        { title: 'Dust & Dawn', year: '2025', role: 'Cinematographer', description: 'Premiered in Un Certain Regard.', link: 'https://sarakhan.work' }
      ]),
      JSON.stringify([
        { platform: 'Website', url: 'https://sarakhan.work' }
      ]),
      'Available for projects',
      'Looking for intimate poetic scripts with strong visual rhythm.',
      'public',
      1,
      now
    );

    // 4. Elena Rostova (Typographer & Independent Publisher)
    insertUser.run('u-elena', 'elena@windervale.art', hash, 'Elena Rostova', 'creative', 1, now, now);
    insertProfile.run(
      'u-elena',
      'Elena Rostova',
      'elena_type',
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80',
      'Tbilisi',
      'Georgia',
      41.7151,
      44.8271,
      'Type designer, zine publisher, and bookmaker running an underground Risograph press for poetry and political pamphlets.',
      JSON.stringify(['Designer', 'Writer', 'Curator']),
      JSON.stringify(['Type Designer', 'Editorial Art Director', 'Printmaker']),
      JSON.stringify(['Risograph', 'Letterpress', 'Custom Font Engineering']),
      JSON.stringify(['Constructivism', 'Underground Zines', 'Brutalist Typography']),
      JSON.stringify([
        { title: 'Cyrillic Fractures', year: '2024', role: 'Type Designer', description: 'Specimen book & variable font release.', link: 'https://type.ge' }
      ]),
      JSON.stringify([
        { platform: 'Press', url: 'https://coldpress.ge' }
      ]),
      'Available for projects',
      'Seeking essays on independent cinema and cassette culture for an upcoming publication.',
      'public',
      1,
      now
    );

    // 5. David Chen (Visual Artist & Spatial Scenographer)
    insertUser.run('u-david', 'david@windervale.art', hash, 'David Chen', 'creative', 1, now, now);
    insertProfile.run(
      'u-david',
      'David Chen',
      'davidchen_art',
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
      'Tokyo / Taipei',
      'Japan',
      35.6762,
      139.6503,
      'Sculptor and projection artist examining the decay of digital physical media and obsolete hardware.',
      JSON.stringify(['Artist', 'Researcher', 'Curator']),
      JSON.stringify(['Spatial Designer', 'Installation Artist']),
      JSON.stringify(['CRT Monitors', 'Steel Fabrication', 'Microcontroller Art']),
      JSON.stringify(['Media Archaeology', 'Cybernetic Philosophy']),
      JSON.stringify([
        { title: 'The Dead Channel', year: '2025', role: 'Artist', description: 'Museum of Contemporary Art Tokyo.', link: 'https://davidchen.jp' }
      ]),
      JSON.stringify([
        { platform: 'Archive', url: 'https://davidchen.jp' }
      ]),
      'Limited',
      'Interested in kinetic lighting for sound performances.',
      'public',
      1,
      now
    );

    // 6. Zeinab Al-Husseini (Documentary Poet & Playwright)
    insertUser.run('u-zeinab', 'zeinab@windervale.art', hash, 'Zeinab Al-Husseini', 'creative', 1, now, now);
    insertProfile.run(
      'u-zeinab',
      'Zeinab Al-Husseini',
      'zeinab_poet',
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=400&q=80',
      'Beirut',
      'Lebanon',
      33.8938,
      35.5018,
      'Writer crafting scripts and prose from community interviews, displaced memories, and sonic archives.',
      JSON.stringify(['Writer', 'Researcher']),
      JSON.stringify(['Screenwriter', 'Dramaturg', 'Poet']),
      JSON.stringify(['Oral History', 'Bilingual Verse', 'Dramaturgy']),
      JSON.stringify(['Archival Ephemera', 'Translation Studies']),
      JSON.stringify([
        { title: 'Salt & Concrete', year: '2024', role: 'Author', description: 'Poetry collection on post-war port districts.', link: 'https://zeinab.art' }
      ]),
      JSON.stringify([
        { platform: 'Works', url: 'https://zeinab.art' }
      ]),
      'Available for projects',
      'Open to co-writing fiction feature films and narrative podcasts.',
      'public',
      1,
      now
    );

    // Default Workspace for Maya
    const wsId = 'ws-maya';
    db.prepare(`
      INSERT OR IGNORE INTO workspaces (id, name, description, owner_id, pin_hash, is_locked, sensitive_lock_enabled, sensitive_pin_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, NULL, 0, 0, NULL, ?, ?)
    `).run(wsId, 'Maya Rao Atelier', 'Independent cinema & moving-image production studio', 'u-maya', now, now);

    db.prepare(`
      INSERT OR IGNORE INTO workspace_members (id, workspace_id, user_id, role, joined_at)
      VALUES (?, ?, ?, 'owner', ?)
    `).run('wm-ws-maya-u-maya', wsId, 'u-maya', now);

    // Sample Project: THE DISSOLVE
    const projId = 'proj-dissolve';
    db.prepare(`
      INSERT OR REPLACE INTO projects (
        id, workspace_id, title, project_type, status, description, cover_image,
        location, target_date, visibility, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      projId,
      wsId,
      'THE DISSOLVE',
      'film',
      'in progress',
      'A 16mm experimental narrative following three estranged archivists uncovering bootleg sound recordings of a lost radio transmission in the desert.',
      'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1200&q=80',
      'Thar Desert / Mumbai',
      '2026-12-15',
      'private',
      'u-maya',
      now,
      now
    );

    // Project Members
    db.prepare(`INSERT OR REPLACE INTO project_members (id, project_id, user_id, role, contribution_area, joined_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      'pm-1', projId, 'u-maya', 'owner', 'Direction & Screenplay', now
    );
    db.prepare(`INSERT OR REPLACE INTO project_members (id, project_id, user_id, role, contribution_area, joined_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      'pm-2', projId, 'u-arjun', 'member', 'Sound Design & Score', now
    );
    db.prepare(`INSERT OR REPLACE INTO project_members (id, project_id, user_id, role, contribution_area, joined_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      'pm-3', projId, 'u-sara', 'member', 'Cinematography & Lighting', now
    );

    // 01. BUILD Tasks
    const insertTask = db.prepare(`
      INSERT OR REPLACE INTO workspace_tasks (id, project_id, title, description, status, priority, assignee_id, deadline, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertTask.run('t-1', projId, 'Finish screenplay final revisions', 'Lock down dialogue for scene 14 (desert bunker confrontation).', 'in_progress', 'urgent', 'u-maya', '2026-09-30', now, now);
    insertTask.run('t-2', projId, 'Review rough cut of reel 02', 'Analyze pacing and grain consistency between reels 1 and 2.', 'todo', 'urgent', 'u-maya', '2026-10-08', now, now);
    insertTask.run('t-3', projId, 'Source hydrophone & wind baffle kit', 'Acquire contact microphones for high-wind dune acoustic tracking.', 'in_progress', 'normal', 'u-arjun', '2026-10-05', now, now);
    insertTask.run('t-4', projId, 'Test Kodak 500T push-processing', 'Shoot test strip at ISO 1000 in dusk ambient shadows.', 'completed', 'normal', 'u-sara', '2026-09-12', now, now);
    insertTask.run('t-5', projId, 'Scout abandoned salt pan radar station', 'Verify access permits and sun angle at 17:30.', 'completed', 'normal', 'u-maya', '2026-09-08', now, now);

    // 03. CAPTURES
    const insertCapture = db.prepare(`
      INSERT OR REPLACE INTO captures (id, project_id, title, content, capture_type, tags, is_pinned, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertCapture.run('c-1', projId, 'Radio static cadence', 'The static between frequencies should not feel like white noise. It should feel like weather. Wind blowing through copper coils.', 'thought', JSON.stringify(['sound', 'mood', 'atmosphere']), 1, 'u-arjun', now);
    insertCapture.run('c-2', projId, 'Reference: Chris Marker’s Sans Soleil', 'Re-watch the Tokyo cat temple sequence. The narration is not exposition; it is a letter sent across time.', 'reference', JSON.stringify(['cinema', 'narrative', 'montage']), 1, 'u-maya', now);
    insertCapture.run('c-3', projId, 'Colour note: Rust on sand', 'Avoid the typical warm golden desert hue. The Thar at twilight is cold violet and burnt zinc.', 'note', JSON.stringify(['color', 'palette']), 0, 'u-sara', now);
    insertCapture.run('c-4', projId, 'Dialogue fragment for Elder Archivist', '“We did not record the music because it was beautiful. We recorded it because nobody else would believe the silence afterward.”', 'fragment', JSON.stringify(['dialogue', 'script']), 1, 'u-maya', now);

    // 04. STUDIO
    const insertAsset = db.prepare(`
      INSERT OR REPLACE INTO studio_assets (id, project_id, name, asset_type, file_url, file_size, notes, uploaded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAsset.run('sa-1', projId, 'The_Dissolve_Treatment_Rev4.pdf', 'script', 'https://windervale.art/docs/treatment_v4.pdf', '2.4 MB', 'Contains complete 18-scene breakdown and visual tone cards.', 'u-maya', now);
    insertAsset.run('sa-2', projId, 'Dune_Wind_TapeLoop_Test01.wav', 'audio', 'https://windervale.art/audio/wind_loop.wav', '18.1 MB', 'Field recording on Nagra 4.2 with custom tape delay.', 'u-arjun', now);
    insertAsset.run('sa-3', projId, 'Kodak_500T_Grain_Lookbook.pdf', 'moodboard', 'https://windervale.art/docs/lookbook.pdf', '8.9 MB', 'Exposure ratios for night scenes with tungsten lamps.', 'u-sara', now);

    // 05. MILESTONES
    const insertMilestone = db.prepare(`
      INSERT OR REPLACE INTO milestones (id, project_id, title, due_date, status, progress, deliverables, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMilestone.run('m-1', projId, 'Screenplay & Shotlist Lock', '2026-09-30', 'in_progress', 85, 'Final draft screenplay, floor plans, lens chart', now);
    insertMilestone.run('m-2', projId, 'Principal Photography (Thar Block)', '2026-11-15', 'upcoming', 15, '12 shooting days on 16mm, raw sound stems on DAT', now);
    insertMilestone.run('m-3', projId, 'Lab Processing & Telecine 4K Scan', '2026-11-28', 'upcoming', 0, '16mm negative developed at Film Lab Mumbai', now);
    insertMilestone.run('m-4', projId, 'Sound Design & Final Mix', '2026-12-10', 'upcoming', 0, '5.1 theatrical surround mix & stereo master', now);

    // 06. MEMORY
    const insertMemory = db.prepare(`
      INSERT OR REPLACE INTO project_memory (id, project_id, title, event_date, event_type, summary, full_context, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMemory.run('mem-1', projId, 'Project Genesis at Subtext Cafe', '2026-08-14', 'insight', 'Maya and Arjun conceived the concept after listening to 1970s unreleased desert folk reel tapes.', 'Initial discussion centered around the fear of physical audio degradation and the erasure of anonymous voices.', 'u-maya', now);
    insertMemory.run('mem-2', projId, 'Format Pivot from Digital to 16mm', '2026-09-02', 'pivot', 'Decided against Arri Alexa Mini in favor of Arriflex 16SR3.', 'Digital sensor was too clean; the desert dust and heat needed to imprint physically onto the celluloid emulsion.', 'u-sara', now);
    insertMemory.run('mem-3', projId, 'First Sound Stems Recorded in Rajasthan', '2026-09-10', 'milestone', 'Arjun captured 6 hours of desert wind through abandoned telegraph lines.', 'The resonant harmonic frequencies will form the core musical theme of the film score.', 'u-arjun', now);

    // 07. DECISIONS
    const insertDecision = db.prepare(`
      INSERT OR REPLACE INTO decisions (id, project_id, title, decision_date, why_context, details, made_by, category, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertDecision.run('dec-1', projId, 'Keep Final Color Grade Monochrome with Violet Undertones', '2026-09-14', 'The visual language should feel archival, tactile, and non-commercial.', 'Agreed unanimously between Maya and Sara after review of test film strips.', 'Maya Rao & Sara Khan', 'Cinematography', now);
    insertDecision.run('dec-2', projId, 'No Synthetic Foley for Wind Elements', '2026-09-08', 'Electronic simulations lack the micro-transients of real airborne sand.', 'All wind sounds will be purely acoustic recordings sourced directly from the Thar salt flats.', 'Arjun Mehta', 'Audio', now);

    // 08. RIGHTS
    const insertRight = db.prepare(`
      INSERT OR REPLACE INTO rights (id, project_id, contributor_name, user_id, role, ownership_percentage, rights_details, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertRight.run('r-1', projId, 'Maya Rao', 'u-maya', 'Director / Writer', 45.0, 'Primary author of original screenplay and directorial vision. 45% copyright share.', 'Includes festival prize distribution.', now);
    insertRight.run('r-2', projId, 'Arjun Mehta', 'u-arjun', 'Sound Designer & Composer', 25.0, 'Full publishing rights to original film score + 25% project master share.', 'Score soundtrack release split equally.', now);
    insertRight.run('r-3', projId, 'Sara Khan', 'u-sara', 'Director of Photography', 20.0, 'Co-ownership of visual master & exclusive exhibition stills rights. 20% share.', 'Stills book rights preserved.', now);
    insertRight.run('r-4', projId, 'Windervale Community Co-op', null, 'Preservation & Archival Pool', 10.0, 'Reserved 10% reserve for future film preservation and lab scan maintenance.', 'Autonomous preservation endowment.', now);

    // 09. AGREEMENTS
    const insertAgreement = db.prepare(`
      INSERT OR REPLACE INTO agreements (id, project_id, title, terms, status, participants, signed_by, effective_date, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAgreement.run(
      'agr-1',
      projId,
      'Core Creative & Rights Memorandum of Understanding',
      '1. CREDIT ATTRIBUTION: All three collaborators shall receive equal-tier prominent single-card title cards in opening and closing credits.\n2. ARCHIVAL PRINTS: Two master 16mm prints shall be struck: one for international touring, one for permanent archival preservation.\n3. OPEN RELEASE: Following the 12-month festival circuit, the film will be hosted openly on Windervale Library with free public access.',
      'agreed',
      JSON.stringify(['Maya Rao (Director)', 'Arjun Mehta (Sound)', 'Sara Khan (Cinematography)']),
      JSON.stringify([
        { user_id: 'u-maya', name: 'Maya Rao', signed_at: '2026-09-05' },
        { user_id: 'u-arjun', name: 'Arjun Mehta', signed_at: '2026-09-06' },
        { user_id: 'u-sara', name: 'Sara Khan', signed_at: '2026-09-06' }
      ]),
      '2026-09-06',
      now
    );

    // 10. MONEY
    const insertMoney = db.prepare(`
      INSERT OR REPLACE INTO financial_transactions (id, project_id, type, amount, currency, category, description, transaction_date, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertMoney.run('mny-1', projId, 'funding', 250000, 'INR', 'Grant', 'Windervale Independent Cinema Seed Grant', '2026-08-20', 'u-maya', now);
    insertMoney.run('mny-2', projId, 'funding', 150000, 'INR', 'Contribution', 'Private Archival Patron Support', '2026-09-01', 'u-maya', now);
    insertMoney.run('mny-3', projId, 'expense', 68000, 'INR', 'Stock', '12 rolls of 16mm Kodak Vision3 500T & 250D', '2026-09-04', 'u-sara', now);
    insertMoney.run('mny-4', projId, 'expense', 32500, 'INR', 'Equipment', 'Arriflex 16SR3 camera package rental deposit', '2026-09-08', 'u-sara', now);
    insertMoney.run('mny-5', projId, 'expense', 18400, 'INR', 'Sound', 'Nagra field recorder service and tape cartridges', '2026-09-10', 'u-arjun', now);

    // 11. OUTCOME
    const insertOutcome = db.prepare(`
      INSERT OR REPLACE INTO outcomes (id, project_id, title, outcome_type, event_date, venue_or_channel, impact_notes, external_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertOutcome.run('out-1', projId, 'Work-in-Progress Screening at CineArchive', 'screening', '2026-10-18', 'Kala Ghoda Arts Center, Mumbai', 'Curated closed-room preview for 40 independent filmmakers and film scholars.', 'https://cinearchive.org', now);
    insertOutcome.run('out-2', projId, 'Rotterdam Tiger Short Competition Entry', 'festival', '2027-01-25', 'International Film Festival Rotterdam', 'Targeted international world premiere submission.', 'https://iffr.com', now);

    // 12. CREDITS
    const insertCredit = db.prepare(`
      INSERT OR REPLACE INTO credits (id, project_id, role_title, contributor_name, user_id, notes, display_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertCredit.run('crd-1', projId, 'DIRECTED & WRITTEN BY', 'Maya Rao', 'u-maya', 'Original Story and Screenplay', 1, now);
    insertCredit.run('crd-2', projId, 'ORIGINAL SCORE & SOUND DESIGN', 'Arjun Mehta', 'u-arjun', 'Field recordings & tape modulation', 2, now);
    insertCredit.run('crd-3', projId, 'DIRECTOR OF PHOTOGRAPHY', 'Sara Khan', 'u-sara', 'Shot on Kodak 16mm film', 3, now);
    insertCredit.run('crd-4', projId, 'PRINT TYPOGRAPHY & TITLE CARDS', 'Elena Rostova', 'u-elena', 'Custom handset letterpress titles', 4, now);

    // 13. IP SLIP SHEETS & TIME-STAMPED PROTECTION
    const insertSlipSheet = db.prepare(`
      INSERT OR REPLACE INTO ip_slip_sheets (
        id, project_id, serial_number, title, asset_type, source_module, source_record_id,
        creator_name, creator_role, ownership_percentage, fingerprint_sha256,
        timestamp_iso, timestamp_epoch, legal_covenant, permitted_uses, territory,
        exclusivity, verification_status, file_name, file_size, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertSlipSheet.run(
      'slip-1',
      projId,
      'WV-SLIP-2026-9A4B-8812',
      'The Dissolve - Shooting Screenplay & Director Treatment (Draft 4.2)',
      'Script / Screenplay',
      'rights',
      'r-1',
      'Maya Rao',
      'Director / Writer',
      45.0,
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      '2026-09-02T10:15:00.000Z',
      1788344100000,
      'This document certifies that the creative work described herein was formally deposited, registered, and cryptographically fingerprinted in the Windervale Creative OS project registry. The creator reserves all moral and statutory rights under international copyright agreements (Berne Convention, WIPO Copyright Treaty). Unauthorized reproduction, adaptation, distribution, AI model ingestion, or unlicensed exploitation is strictly prohibited without prior written covenant.',
      JSON.stringify(['reproduce', 'adapt', 'exhibit', 'monetize']),
      'Worldwide',
      'exclusive',
      'sealed',
      'The_Dissolve_Screenplay_v4.2.pdf',
      '1.8 MB',
      'Official locked shooting screenplay deposited prior to 16mm camera production.',
      'u-maya',
      '2026-09-02T10:15:00.000Z',
      '2026-09-02T10:15:00.000Z'
    );

    insertSlipSheet.run(
      'slip-2',
      projId,
      'WV-SLIP-2026-72C1-4D90',
      'The Dissolve - Original 16mm Analog Film Score & 24-Bit Stems',
      'Master Recording',
      'studio',
      'r-2',
      'Arjun Mehta',
      'Sound Designer & Composer',
      25.0,
      '9f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069',
      '2026-09-04T14:30:00.000Z',
      1788532200000,
      'This document certifies that the master sound recording and musical score described herein were deposited and fingerprinted in the Windervale OS. The composer retains all mechanical, synchronization, and publishing ownership shares.',
      JSON.stringify(['sync', 'distribute', 'license', 'monetize']),
      'Worldwide',
      'exclusive',
      'sealed',
      'The_Dissolve_Score_24Bit_Stems.zip',
      '420 MB',
      '24-Bit 96kHz multitrack stems and master audio recordings captured in Rajasthan.',
      'u-arjun',
      '2026-09-04T14:30:00.000Z',
      '2026-09-04T14:30:00.000Z'
    );

    insertSlipSheet.run(
      'slip-3',
      projId,
      'WV-SLIP-2026-33E5-BF14',
      '16mm Kodak Vision3 Celluloid Camera Negatives & Lab Prints',
      'Footage / Film Print',
      'rights',
      'r-3',
      'Sara Khan',
      'Director of Photography',
      20.0,
      'c5d2e3f4a1b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4',
      '2026-09-05T09:45:00.000Z',
      1788601500000,
      'This document certifies the physical deposit and digital registration of raw 16mm celluloid negative camera rolls and laboratory optical prints.',
      JSON.stringify(['exhibit', 'reproduce', 'distribute']),
      'Worldwide',
      'exclusive',
      'sealed',
      'Rolls_01_to_12_KodakVision3_CanisterLog.pdf',
      '4.2 MB',
      'Original camera canister negative manifests with laboratory timing certificates.',
      'u-sara',
      '2026-09-05T09:45:00.000Z',
      '2026-09-05T09:45:00.000Z'
    );

    // Project 2: BLACKPRINT ZINE
    const projId2 = 'proj-blackprint';
    db.prepare(`
      INSERT OR REPLACE INTO projects (
        id, title, project_type, status, description, cover_image,
        location, target_date, visibility, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      projId2,
      'BLACKPRINT ISSUE 04: TAPE NOISE',
      'publication',
      'planning',
      'A 64-page Risograph publication exploring underground cassette duplication culture, bootleg aesthetics, and magnetic tape decay.',
      'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=1200&q=80',
      'Tbilisi / Berlin',
      '2026-11-30',
      'public',
      'u-elena',
      now,
      now
    );
    db.prepare(`INSERT OR REPLACE INTO project_members (id, project_id, user_id, role, contribution_area, joined_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      'pm-b1', projId2, 'u-elena', 'owner', 'Editor-in-Chief & Risograph Production', now
    );
    db.prepare(`INSERT OR REPLACE INTO project_members (id, project_id, user_id, role, contribution_area, joined_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
      'pm-b2', projId2, 'u-arjun', 'member', 'Cassette Archive Essays', now
    );

    // Library Articles
    const insertLibrary = db.prepare(`
      INSERT OR REPLACE INTO library_posts (id, title, subtitle, author_name, author_id, category, content, reading_time, cover_image, tags, published_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertLibrary.run(
      'lib-1',
      'The Ethics of Grain: Why Celluloid Still Refuses to Die',
      'A reflection on physical medium permanence, dust artifacts, and why digital sensors cannot imitate human touch.',
      'Maya Rao',
      'u-maya',
      'essay',
      'We live in a culture obsessed with sharpening. Every smartphone sensor claims to eliminate darkness, smoothing skin, erasing shadow noise, interpolating missing details through mathematical averages.\n\nYet grain is not noise. Grain is the physical imprint of silver halide crystals reacting to photon strikes. When you project a 16mm print, you are not looking at a stream of raster lines. You are looking at miniature constellations of metal floating in gelatin.\n\nIn our studio in Mumbai, the film arrives warm from the lab. There is a specific smell - acetic acid, damp paper, warm iron. Every cut is irrevocable. If you cut the negative two frames too early, you cannot press Command-Z.\n\nThis irrevocability is where respect begins. It forces the director to watch the human being in front of the camera, rather than looking at an iPad monitor fifty feet away.',
      '6 min read',
      'https://images.unsplash.com/photo-1485846234645-a62644f84728?auto=format&fit=crop&w=1200&q=80',
      JSON.stringify(['Cinema', '16mm', 'Materiality', 'Analogue']),
      '2026-09-02'
    );

    insertLibrary.run(
      'lib-2',
      'Sub-Bass as Architecture: Notes on Low Frequencies in Industrial Concrete',
      'How physical acoustic waves alter human emotional perception in abandoned spaces.',
      'Arjun Mehta',
      'u-arjun',
      'research',
      'Sound above 1,000 Hz travels like an arrow. You can trace its direction; you can shield your ear with your hand. But sound below 60 Hz does not travel like an arrow - it behaves like water.\n\nWhen we placed contact microphones on the reinforced concrete pillars of the defunct cotton mills in Parel, the meters showed vibration even when the street outside was silent. The earth itself was reverberating from train lines two kilometers away.\n\nLow frequencies vibrate the sternum before they reach the eardrum. They evoke primal somatic memory. In our upcoming collaboration, we treat sub-bass not as an aggressive club tool, but as architectural scaffolding.',
      '8 min read',
      'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80',
      JSON.stringify(['Sound', 'Acoustics', 'Concrete', 'Architecture']),
      '2026-08-24'
    );

    insertLibrary.run(
      'lib-3',
      'The Underground Press Manifesto: Type at the Speed of Paper',
      'Why we print on 80gsm newsprint when screens are infinite.',
      'Elena Rostova',
      'u-elena',
      'manifesto',
      'A screen belongs to whoever controls the browser, the operating system, the battery, the server farm in Virginia.\n\nA printed pamphlet in your coat pocket belongs to you.\n\nWhen we produce zines in Tbilisi, we choose high-density soy inks that bleed slightly into the wood pulp. We choose fonts with sharp ink traps that catch ink like rain in a stone basin. A printed page can be handed across a border, folded into a passport, passed under a desk, or hidden beneath floorboards for thirty years.\n\nDo not surrender your words to clouds you will never own.',
      '4 min read',
      'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=1200&q=80',
      JSON.stringify(['Typography', 'Print', 'Zines', 'Publishing']),
      '2026-08-10'
    );

    // Fund Grants
    const insertGrant = db.prepare(`
      INSERT OR REPLACE INTO fund_grants (id, title, funder_name, grant_amount, currency, deadline, status, description, eligibility, criteria, supported_disciplines)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertGrant.run(
      'fnd-1',
      'Analogue Arts & Moving-Image Fellowship 2026',
      'Windervale Creative Endowment',
      200000,
      'INR',
      '2026-11-15',
      'open',
      'Direct, non-dilutive grant supporting independent filmmakers and photographers working with physical film, photographic darkrooms, or tactile print processes.',
      'Open to independent creatives globally. Priority given to underrepresented voices and projects without commercial studio backing.',
      JSON.stringify(['Demonstrated commitment to physical materials', 'Collaborative project agreement established in Windervale', 'Transparent rights sharing breakdown']),
      JSON.stringify(['Filmmaker', 'Photographer', 'Artist'])
    );

    insertGrant.run(
      'fnd-2',
      'Acoustic Ecology & Field Sound Grant',
      'Subtext Sound Research Trust',
      120000,
      'INR',
      '2026-10-31',
      'open',
      'Grants for composers, sound artists, and researchers documenting vanishing acoustic landscapes, oral traditions, and bio-acoustic frequencies.',
      'Open to sound artists, musicians, and audio researchers.',
      JSON.stringify(['Clear field recording methodology', 'Archival preservation plan', 'Fair artist fee allocation']),
      JSON.stringify(['Musician', 'Sound Artist', 'Researcher'])
    );

    // Notifications
    const insertNotif = db.prepare(`
      INSERT OR REPLACE INTO notifications (id, user_id, type, title, message, link, is_read, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotif.run('notif-1', 'u-maya', 'workspace', 'Task Completed', 'Sara Khan completed the Kodak 500T push-processing test.', '/workspace/proj-dissolve?tool=build', 0, now);
    insertNotif.run('notif-2', 'u-maya', 'connection', 'New Connection', 'David Chen connected with your creative profile.', '/profile/u-david', 0, now);
    insertNotif.run('notif-3', 'u-maya', 'workspace', 'Decision Recorded', 'New decision logged: Keep Final Color Grade Monochrome.', '/workspace/proj-dissolve?tool=decisions', 1, now);
  }
} catch (err) {
  console.error('[WINDERVALE WARNING] Non-fatal error during seedTestFixtures:', err);
}
}

export function ensureUserWorkspace(userId: string, userName?: string): string {
  const membership = db.prepare(`
    SELECT workspace_id FROM workspace_members WHERE user_id = ? ORDER BY CASE role WHEN 'owner' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END LIMIT 1
  `).get(userId) as { workspace_id: string } | undefined;

  if (membership?.workspace_id) {
    db.prepare("UPDATE projects SET workspace_id = ? WHERE created_by = ? AND (workspace_id IS NULL OR workspace_id = '')").run(membership.workspace_id, userId);
    return membership.workspace_id;
  }

  const wsId = `ws-${userId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const now = new Date().toISOString();
  const name = userName ? `${userName}'s Atelier` : 'Creative Atelier';

  const existingWs = db.prepare('SELECT id FROM workspaces WHERE id = ?').get(wsId) as any;
  if (!existingWs) {
    db.prepare(`
      INSERT INTO workspaces (id, name, owner_id, pin_hash, is_locked, sensitive_lock_enabled, created_at, updated_at)
      VALUES (?, ?, ?, NULL, 0, 0, ?, ?)
    `).run(wsId, name, userId, now, now);
  }

  const existingMember = db.prepare('SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ?').get(wsId, userId) as any;
  if (!existingMember) {
    db.prepare(`
      INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at)
      VALUES (?, ?, ?, 'owner', ?)
    `).run(`wm-${wsId}-${userId}`, wsId, userId, now);
  }

  db.prepare("UPDATE projects SET workspace_id = ? WHERE created_by = ? AND (workspace_id IS NULL OR workspace_id = '')").run(wsId, userId);
  return wsId;
}

export function logWorkspaceActivity(
  workspaceId: string | null,
  projectId: string | string[] | null,
  userId: string,
  userName: string,
  moduleKeyOrAction: string,
  actionTypeOrTitle: string,
  title?: string,
  details?: string
): void {
  try {
    const pid = Array.isArray(projectId) ? projectId[0] : projectId;
    const resolvedModule = title !== undefined ? moduleKeyOrAction : 'WORKSPACE';
    const resolvedAction = title !== undefined ? actionTypeOrTitle : moduleKeyOrAction;
    const resolvedTitle = title !== undefined ? title : actionTypeOrTitle;
    const id = `act-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO workspace_activities (id, workspace_id, project_id, user_id, user_name, module_key, action_type, title, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, workspaceId || null, pid || null, userId, userName, resolvedModule, resolvedAction, resolvedTitle, details || null, now);
  } catch (err) {
    console.error('Error logging workspace activity:', err);
  }
}

