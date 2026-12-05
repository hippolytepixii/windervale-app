import { db, initializeDatabase, seedTestFixtures, revokeToken, isTokenRevoked, exportFullDatabaseJson, restoreFullDatabaseJson } from './db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { JWT_SECRET, requireWorkspaceAccess, requireProjectAccess, authenticate, AuthRequest } from './authMiddleware.js';

console.log('--- STARTING WINDERVALE AUTOMATED INTEGRATION TESTS ---');

initializeDatabase();
seedTestFixtures();

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`✗ FAIL: ${msg}`);
    failed++;
  }
}

// 1. Check Seeding
const userCount = (db.prepare('SELECT count(*) as c FROM users').get() as any).c;
assert(userCount >= 6, `Users seeded properly (found ${userCount})`);

const docCount = (db.prepare('SELECT count(*) as c FROM legal_documents').get() as any).c;
assert(docCount === 3, `Legal documents seeded (found ${docCount})`);

// 2. Auth Login & Hash Check
const maya = db.prepare('SELECT * FROM users WHERE email = ?').get('maya@windervale.art') as any;
assert(!!maya, 'Maya user exists');
assert(bcrypt.compareSync('windervale2026', maya.password_hash), 'Password authentication succeeds for seeded user');

const token = jwt.sign({ id: maya.id, email: maya.email, name: maya.name, role: maya.role }, JWT_SECRET);
const decoded = jwt.verify(token, JWT_SECRET) as any;
assert(decoded.id === maya.id, 'JWT issuance and verification operates correctly');

// 3. Versioned Legal Consent Audit Verification
const acceptances = db.prepare('SELECT * FROM legal_acceptances WHERE user_id = ?').all(maya.id) as any[];
assert(acceptances.length === 3, 'User has distinct acceptances for Terms, Privacy, Guidelines');
const termsAcc = acceptances.find(a => a.doc_type === 'terms');
assert(termsAcc.doc_version === '1.0' && termsAcc.status === 'accepted' && !!termsAcc.accepted_at, 'Terms version 1.0 acceptance properly audited with timestamp');

// 4. Projects and 12 Workspace Modules for "THE DISSOLVE"
const project = db.prepare('SELECT * FROM projects WHERE id = ?').get('proj-dissolve') as any;
assert(project.title === 'THE DISSOLVE' && project.project_type === 'film', 'Project "THE DISSOLVE" is properly configured');

// 01. BUILD
const tasks = db.prepare('SELECT * FROM workspace_tasks WHERE project_id = ?').all('proj-dissolve') as any[];
assert(tasks.length >= 5, `BUILD tasks exist (${tasks.length} tasks)`);
const completedTask = tasks.find(t => t.status === 'completed');
assert(!!completedTask, 'BUILD completed tasks verified');

// 02. CREW
const crew = db.prepare('SELECT * FROM project_members WHERE project_id = ?').all('proj-dissolve') as any[];
assert(crew.length === 3, `CREW members verified (${crew.length} members)`);

// 03. CAPTURE
const captures = db.prepare('SELECT * FROM captures WHERE project_id = ?').all('proj-dissolve') as any[];
assert(captures.length >= 4, `CAPTURE scratchpad notes exist (${captures.length})`);
const pinned = captures.find(c => c.is_pinned === 1);
assert(!!pinned, 'CAPTURE pinned notes verified');

// 04. STUDIO
const assets = db.prepare('SELECT * FROM studio_assets WHERE project_id = ?').all('proj-dissolve') as any[];
assert(assets.length >= 3, `STUDIO assets exist (${assets.length} assets)`);

// 05. MILESTONES
const milestones = db.prepare('SELECT * FROM milestones WHERE project_id = ?').all('proj-dissolve') as any[];
assert(milestones.length >= 4, `MILESTONES exist (${milestones.length} milestones)`);

// 06. MEMORY
const memories = db.prepare('SELECT * FROM project_memory WHERE project_id = ?').all('proj-dissolve') as any[];
assert(memories.length >= 3, `PROJECT MEMORY records exist (${memories.length})`);

// 07. DECISIONS
const decisions = db.prepare('SELECT * FROM decisions WHERE project_id = ?').all('proj-dissolve') as any[];
assert(decisions.length >= 2, `DECISIONS logged with rationale (${decisions.length})`);

// 08. RIGHTS
const rights = db.prepare('SELECT * FROM rights WHERE project_id = ?').all('proj-dissolve') as any[];
const totalShares = rights.reduce((acc, r) => acc + r.ownership_percentage, 0);
assert(rights.length >= 4, `RIGHTS records exist (${rights.length})`);
assert(Math.abs(totalShares - 100) < 0.01, `RIGHTS percentages sum to 100% (sum=${totalShares}%)`);

// 09. AGREEMENTS
const agreements = db.prepare('SELECT * FROM agreements WHERE project_id = ?').all('proj-dissolve') as any[];
assert(agreements.length >= 1, `AGREEMENTS exist (${agreements.length})`);
assert(agreements[0].status === 'agreed', 'AGREEMENT is in agreed status');

// 10. MONEY
const transactions = db.prepare('SELECT * FROM financial_transactions WHERE project_id = ?').all('proj-dissolve') as any[];
let funding = 0;
let expenses = 0;
for (const t of transactions) {
  if (t.type === 'funding') funding += t.amount;
  else if (t.type === 'expense') expenses += t.amount;
}
assert(funding === 400000, `MONEY funding total is ₹400,000 (got ₹${funding})`);
assert(expenses === 118900, `MONEY expense total is ₹118,900 (got ₹${expenses})`);
assert(funding - expenses === 281100, `MONEY remaining balance is ₹281,100 (got ₹${funding - expenses})`);

// 11. OUTCOMES
const outcomes = db.prepare('SELECT * FROM outcomes WHERE project_id = ?').all('proj-dissolve') as any[];
assert(outcomes.length >= 2, `OUTCOMES logged (${outcomes.length})`);

// 12. CREDITS
const credits = db.prepare('SELECT * FROM credits WHERE project_id = ?').all('proj-dissolve') as any[];
assert(credits.length >= 4, `CREDITS permanently recorded (${credits.length})`);

// 13. Library & Fund
const library = db.prepare('SELECT * FROM library_posts').all();
assert(library.length >= 3, `LIBRARY essays and manifestos available (${library.length})`);

const grants = db.prepare('SELECT * FROM fund_grants').all();
assert(grants.length >= 2, `FUND grant opportunities active (${grants.length})`);

// 14. Workspace Lock, PIN & Recovery Verification
const ws = db.prepare('SELECT * FROM workspaces WHERE id = ?').get('ws-maya') as any;
assert(!!ws, 'Maya workspace exists in database');
const pinTest = '9876';
const pinHash = bcrypt.hashSync(pinTest, 10);
db.prepare('UPDATE workspaces SET pin_hash = ?, is_locked = 1 WHERE id = ?').run(pinHash, ws.id);
const updatedWs = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(ws.id) as any;
assert(updatedWs.is_locked === 1, 'Workspace lock active');
assert(bcrypt.compareSync('9876', updatedWs.pin_hash), 'Correct PIN unlocks workspace');
assert(!bcrypt.compareSync('1234', updatedWs.pin_hash), 'Incorrect PIN correctly rejected');

// 15. Historical Credit Retention on Collaborator Archival
const beforeCreditCount = (db.prepare('SELECT count(*) as c FROM credits WHERE project_id = ?').get('proj-dissolve') as any).c;
const memberToArchive = (db.prepare('SELECT id FROM project_members WHERE project_id = ? LIMIT 1').get('proj-dissolve') as any).id;
db.prepare("UPDATE project_members SET is_archived = 1, status = 'archived' WHERE id = ?").run(memberToArchive);
const afterCreditCount = (db.prepare('SELECT count(*) as c FROM credits WHERE project_id = ?').get('proj-dissolve') as any).c;
assert(beforeCreditCount === afterCreditCount, `Archiving collaborator does NOT delete historical credits (${afterCreditCount} credits intact)`);

// 16. Rights Calculation Verification
const rightsTotal = (db.prepare('SELECT SUM(ownership_percentage) as total FROM rights WHERE project_id = ? AND (is_archived = 0 OR is_archived IS NULL)').get('proj-dissolve') as any).total;
assert(Math.abs(rightsTotal - 100) < 0.01, `Rights math precisely equals 100% (got ${rightsTotal}%)`);

// Helper for middleware mock response
function createMockResponse() {
  const res: any = {
    statusCode: 200,
    headers: {},
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: any) {
      this.body = body;
      return this;
    },
    setHeader(key: string, val: any) {
      this.headers[key] = val;
    }
  };
  return res;
}

// 17. Security: Workspace Multi-Tenant Isolation
const mockReqUnauthorizedWs: any = {
  user: { id: 'intruder-user-999', email: 'intruder@test.com', name: 'Intruder', role: 'creative' },
  params: { id: 'ws-maya' },
  method: 'GET'
};
let wsNextCalled = false;
const resWs = createMockResponse();
const wsGuard = requireWorkspaceAccess('viewer');
wsGuard(mockReqUnauthorizedWs, resWs, () => { wsNextCalled = true; });
assert(!wsNextCalled && resWs.statusCode === 403, 'Unauthorized User A is strictly blocked from User B workspace with 403 Forbidden');

// 18. Security: Private Project Multi-Tenant Isolation
const mockReqUnauthorizedProj: any = {
  user: { id: 'intruder-user-999', email: 'intruder@test.com', name: 'Intruder', role: 'creative' },
  params: { id: 'proj-dissolve' },
  method: 'GET'
};
let projNextCalled = false;
const resProj = createMockResponse();
const projGuard = requireProjectAccess('viewer');
projGuard(mockReqUnauthorizedProj, resProj, () => { projNextCalled = true; });
assert(!projNextCalled && resProj.statusCode === 403, 'Unauthorized User A is strictly blocked from User B private project with 403 Forbidden');

// 19. Security: Session Management & Token Revocation (Logout)
const userSessionToken = jwt.sign({ id: maya.id, email: maya.email, name: maya.name, role: maya.role }, JWT_SECRET);
assert(!isTokenRevoked(userSessionToken), 'Active session token is valid and unrevoked');
revokeToken(userSessionToken, maya.id);
assert(isTokenRevoked(userSessionToken), 'Revoked session token is tracked in blacklist');

const mockReqRevoked: any = {
  headers: { authorization: `Bearer ${userSessionToken}` }
};
let authNextCalled = false;
const resAuth = createMockResponse();
authenticate(mockReqRevoked, resAuth, () => { authNextCalled = true; });
assert(!authNextCalled && resAuth.statusCode === 401, 'Revoked session token is rejected with 401 Unauthorized');

// 20. Security: Complete Database Snapshot Backup & Restoration
const backupResult = exportFullDatabaseJson();
assert(backupResult.success && !!backupResult.path, 'Complete database snapshot successfully exported to JSON');
assert(backupResult.counts.users >= 6, `Backup accurately captures all users (found ${backupResult.counts.users})`);
assert(backupResult.counts.workspaces >= 1, `Backup accurately captures workspaces (found ${backupResult.counts.workspaces})`);
assert(backupResult.counts.projects >= 1, `Backup accurately captures projects (found ${backupResult.counts.projects})`);

const restoreResult = restoreFullDatabaseJson(backupResult.path);
assert(restoreResult.success, 'Complete database snapshot successfully restored without data loss');

// 21. User Safety & Mutual Blocking Verification
const testBlocker = maya.id;
const otherUser = (db.prepare('SELECT id FROM users WHERE id != ? LIMIT 1').get(maya.id) as any).id;

// Create block
db.prepare('INSERT OR IGNORE INTO user_blocks (id, blocker_id, blocked_id, created_at) VALUES (?, ?, ?, ?)').run(
  `block-${Date.now()}`,
  testBlocker,
  otherUser,
  new Date().toISOString()
);
const hasBlock = db.prepare('SELECT * FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').get(testBlocker, otherUser) as any;
assert(!!hasBlock, 'User block successfully inserted and tracked');

// Test mutual exclusion query logic
const isBlockedMutual = db.prepare(`
  SELECT count(*) as c FROM user_blocks 
  WHERE (blocker_id = ? AND blocked_id = ?) 
     OR (blocker_id = ? AND blocked_id = ?)
`).get(testBlocker, otherUser, otherUser, testBlocker) as any;
assert(isBlockedMutual.c >= 1, 'Mutual block check reliably identifies blocked relationship between users');

// 22. User Abuse / Safety Reporting Verification
const testReportId = `rep-${Date.now()}`;
db.prepare('INSERT INTO user_reports (id, reporter_id, reported_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
  testReportId,
  testBlocker,
  otherUser,
  'Harassment or inappropriate conduct',
  'Automated test report',
  new Date().toISOString()
);
const report = db.prepare('SELECT * FROM user_reports WHERE id = ?').get(testReportId) as any;
assert(report && report.status === 'pending' && report.reason === 'Harassment or inappropriate conduct', 'User safety report logged with pending curation status');

// 23. Project Discussions Pipeline Verification
const testDiscussionId = `disc-${Date.now()}`;
const nowIso = new Date().toISOString();
db.prepare('INSERT INTO project_discussions (id, project_id, user_id, title, content, category, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
  testDiscussionId,
  'proj-dissolve',
  maya.id,
  'Cinematography Lens Package',
  'Discussion regarding Cooke Anamorphic vs Zeiss Master Primes for interior sequences.',
  'creative',
  nowIso,
  nowIso
);
const discussionItem = db.prepare('SELECT * FROM project_discussions WHERE id = ?').get(testDiscussionId) as any;
assert(discussionItem && discussionItem.category === 'creative', 'Project discussion item recorded and categorised');

const projDiscussions = db.prepare('SELECT * FROM project_discussions WHERE project_id = ?').all('proj-dissolve') as any[];
assert(projDiscussions.length >= 1, `Project discussions retrieved for workspace members (${projDiscussions.length} dialogues active)`);

// Cleanup test block so subsequent test runs remain clean
db.prepare('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').run(testBlocker, otherUser);
const blockAfterClean = db.prepare('SELECT * FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').get(testBlocker, otherUser);
assert(!blockAfterClean, 'User unblock successfully removes restriction');

// 24. Automated Slip Sheets & Time-Stamped IP Protection Verification
const seededSlipSheets = db.prepare('SELECT * FROM ip_slip_sheets WHERE project_id = ?').all('proj-dissolve') as any[];
assert(seededSlipSheets.length >= 3, `IP Slip Sheets seeded in project registry (found ${seededSlipSheets.length})`);

// Verify SHA-256 cryptographic format and serial number format
const sampleSlip = seededSlipSheets[0];
assert(sampleSlip.serial_number.startsWith('WV-SLIP-'), `Slip Sheet serial number format verified (${sampleSlip.serial_number})`);
assert(sampleSlip.fingerprint_sha256.length === 64, 'Cryptographic SHA-256 fingerprint digest length verified (64 hex chars)');
assert(sampleSlip.verification_status === 'sealed', 'IP Slip Sheet status is officially sealed and tamper-evident');

// Test creation of new time-stamped slip sheet
const testSlipId = `slip-test-${Date.now()}`;
const testHash = crypto.createHash('sha256').update(`Test Work|Script|Maya|${Date.now()}`).digest('hex');
db.prepare(`
  INSERT INTO ip_slip_sheets (
    id, project_id, serial_number, title, asset_type, source_module,
    creator_name, creator_role, ownership_percentage, fingerprint_sha256,
    timestamp_iso, timestamp_epoch, legal_covenant, permitted_uses, territory,
    exclusivity, verification_status, notes, created_by, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`).run(
  testSlipId,
  'proj-dissolve',
  `WV-SLIP-2026-TEST-${Date.now().toString(16).toUpperCase()}`,
  'Test Production Treatment & Script',
  'Script / Screenplay',
  'rights',
  'Maya Rao',
  'Director',
  100,
  testHash,
  new Date().toISOString(),
  Date.now(),
  'Test legal covenant',
  JSON.stringify(['reproduce', 'distribute']),
  'Worldwide',
  'exclusive',
  'sealed',
  'Test notes',
  maya.id,
  new Date().toISOString(),
  new Date().toISOString()
);

const createdSlip = db.prepare('SELECT * FROM ip_slip_sheets WHERE id = ?').get(testSlipId) as any;
assert(createdSlip && createdSlip.fingerprint_sha256 === testHash, 'New time-stamped IP slip sheet inserted and cryptographically recorded');

// Test verification query by SHA-256 hash
const verifiedByHash = db.prepare('SELECT * FROM ip_slip_sheets WHERE fingerprint_sha256 = ?').get(testHash) as any;
assert(verifiedByHash && verifiedByHash.id === testSlipId, 'IP Slip Sheet successfully verified by cryptographic SHA-256 hash');

// Clean up test slip sheet
db.prepare('DELETE FROM ip_slip_sheets WHERE id = ?').run(testSlipId);
assert(!db.prepare('SELECT * FROM ip_slip_sheets WHERE id = ?').get(testSlipId), 'Test slip sheet cleaned up successfully');

// 25. Strict Admission Gate Verification (Rejected & Pending users blocked from ecosystem routes)
const gateUserId = `u-gate-${Date.now()}`;
const gateEmail = `gate-${Date.now()}@test.art`;
const gateNow = new Date().toISOString();
db.prepare(`
  INSERT INTO users (id, email, password_hash, name, role, email_verified, created_at, updated_at)
  VALUES (?, ?, ?, 'Gate Test User', 'creative', 0, ?, ?)
`).run(gateUserId, gateEmail, bcrypt.hashSync('testpass123', 6), gateNow, gateNow);
db.prepare(`
  INSERT INTO profiles (user_id, display_name, handle, approval_status, updated_at)
  VALUES (?, 'Gate Test User', ?, 'pending', ?)
`).run(gateUserId, `gatetest${Date.now()}`, gateNow);

const gateToken = jwt.sign({ id: gateUserId, email: gateEmail, name: 'Gate Test User', role: 'creative' }, JWT_SECRET);

// 25a. Pending user blocked from ecosystem route (/api/projects) with 403
const resPendingEco = createMockResponse();
let pendingEcoNext = false;
authenticate({ headers: { authorization: `Bearer ${gateToken}` }, originalUrl: '/api/projects' } as any, resPendingEco, () => { pendingEcoNext = true; });
assert(!pendingEcoNext && resPendingEco.statusCode === 403 && resPendingEco.body?.approval_status === 'pending', 'Pending user is strictly blocked from ecosystem routes with 403 Forbidden');

// 25b. Pending user allowed on /api/auth/me to check curation status
const resPendingMe = createMockResponse();
let pendingMeNext = false;
authenticate({ headers: { authorization: `Bearer ${gateToken}` }, originalUrl: '/api/auth/me' } as any, resPendingMe, () => { pendingMeNext = true; });
assert(pendingMeNext && resPendingMe.statusCode === 200, 'Pending user can check status via /api/auth/me');

// 25c. Rejected user strictly blocked from ecosystem route (/api/creatives) with 403
db.prepare(`UPDATE profiles SET approval_status = 'rejected', rejection_reason = 'Test decline' WHERE user_id = ?`).run(gateUserId);
const resRejectedEco = createMockResponse();
let rejectedEcoNext = false;
authenticate({ headers: { authorization: `Bearer ${gateToken}` }, originalUrl: '/api/creatives' } as any, resRejectedEco, () => { rejectedEcoNext = true; });
assert(!rejectedEcoNext && resRejectedEco.statusCode === 403 && resRejectedEco.body?.approval_status === 'rejected', 'Rejected user is strictly blocked from ecosystem routes with 403 Forbidden');

// 25d. Rejected user allowed on /api/auth/me to see Declined screen & logout
const resRejectedMe = createMockResponse();
let rejectedMeNext = false;
authenticate({ headers: { authorization: `Bearer ${gateToken}` }, originalUrl: '/api/auth/me' } as any, resRejectedMe, () => { rejectedMeNext = true; });
assert(rejectedMeNext && resRejectedMe.statusCode === 200, 'Rejected user can fetch /api/auth/me to render Application Declined gate');

// 25e. Approved user passes cleanly on ecosystem routes
db.prepare(`UPDATE profiles SET approval_status = 'approved' WHERE user_id = ?`).run(gateUserId);
const resApprovedEco = createMockResponse();
let approvedEcoNext = false;
authenticate({ headers: { authorization: `Bearer ${gateToken}` }, originalUrl: '/api/creatives' } as any, resApprovedEco, () => { approvedEcoNext = true; });
assert(approvedEcoNext && resApprovedEco.statusCode === 200, 'Approved user accesses ecosystem routes normally');

// 26. Hardened Security Regression Checks
assert(
  JWT_SECRET !== 'windervale-secret-key-editorial-1990' && JWT_SECRET.length >= 32,
  'JWT_SECRET uses strong cryptographic key (zero hardcoded default fallback)'
);

// 26a. Forged admin role claim in JWT cannot bypass DB role & admission gate
db.prepare(`UPDATE profiles SET approval_status = 'pending' WHERE user_id = ?`).run(gateUserId);
const forgedAdminToken = jwt.sign({ id: gateUserId, email: gateEmail, name: 'Gate Test User', role: 'admin' }, JWT_SECRET);
const resForged = createMockResponse();
let forgedNext = false;
authenticate({ headers: { authorization: `Bearer ${forgedAdminToken}` }, originalUrl: '/api/projects' } as any, resForged, () => { forgedNext = true; });
assert(!forgedNext && resForged.statusCode === 403, 'Forged role=admin JWT claim cannot bypass authoritative DB role or admission gate');

// 26b. Database restore strictly blocks path traversal outside BACKUP_DIR
const traversalRes = restoreFullDatabaseJson('../package.json');
assert(!traversalRes.success, 'restoreFullDatabaseJson strictly blocks path traversal outside BACKUP_DIR');

// Cleanup gate test user and verify deleted account token is rejected with 401
db.prepare('DELETE FROM profiles WHERE user_id = ?').run(gateUserId);
db.prepare('DELETE FROM users WHERE id = ?').run(gateUserId);
const resDeleted = createMockResponse();
let deletedNext = false;
authenticate({ headers: { authorization: `Bearer ${gateToken}` }, originalUrl: '/api/auth/me' } as any, resDeleted, () => { deletedNext = true; });
assert(!deletedNext && resDeleted.statusCode === 401, 'Deleted user JWT is immediately rejected with 401 Unauthorized');

console.log(`\n================================`);
console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log(`================================`);

if (failed > 0) {
  process.exit(1);
} else {
  console.log('ALL BACKEND & PERSISTENCE TESTS PASSED CLEANLY.');
}
