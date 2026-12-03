import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { AuthUser, UserRole } from '../shared/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'thinkbridge.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('student', 'teacher')),
    class_name TEXT NOT NULL DEFAULT 'Lớp 9A',
    password_hash TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    chestnuts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'Chung',
    mode TEXT NOT NULL DEFAULT 'chat' CHECK(mode IN ('chat', 'tutor')),
    current_step INTEGER NOT NULL DEFAULT 1,
    self_attempt_count INTEGER NOT NULL DEFAULT 0,
    correct_attempt_count INTEGER NOT NULL DEFAULT 0,
    hint_count INTEGER NOT NULL DEFAULT 0,
    solution_unlocked INTEGER NOT NULL DEFAULT 0,
    early_solution_attempts INTEGER NOT NULL DEFAULT 0,
    pending_check_question TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender TEXT NOT NULL CHECK(sender IN ('student', 'assistant', 'system')),
    action_type TEXT NOT NULL DEFAULT 'question',
    content TEXT NOT NULL,
    image_data_url TEXT,
    is_correct INTEGER,
    reward_points INTEGER NOT NULL DEFAULT 0,
    reward_chestnuts INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS behavior_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    conversation_id TEXT,
    subject TEXT NOT NULL DEFAULT 'Chung',
    event_type TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reward_transactions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delta_points INTEGER NOT NULL DEFAULT 0,
    delta_chestnuts INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS study_notes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    conversation_id TEXT,
    subject TEXT NOT NULL DEFAULT 'Chung',
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo', 'in_progress', 'done')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS journal_goals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    week_key TEXT NOT NULL,
    goal_text TEXT NOT NULL,
    reflection_text TEXT NOT NULL DEFAULT '',
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS gifts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    cost_chestnuts INTEGER NOT NULL,
    category TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS gift_redemptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    gift_id TEXT NOT NULL REFERENCES gifts(id),
    gift_name TEXT NOT NULL,
    cost_chestnuts INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved')),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS survey_responses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    confidence_score INTEGER NOT NULL,
    self_try_habit TEXT NOT NULL,
    helpful_part TEXT NOT NULL,
    feedback_text TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mini_game_runs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    score INTEGER NOT NULL,
    total_questions INTEGER NOT NULL,
    reward_points INTEGER NOT NULL,
    reward_chestnuts INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS teacher_notes (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    teacher_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_note TEXT NOT NULL,
    focus_level TEXT NOT NULL DEFAULT 'Cần theo dõi',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at ASC);
  CREATE INDEX IF NOT EXISTS idx_events_user_date ON behavior_events(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_events_date ON behavior_events(created_at);
`);

// Ensure gift catalog items exist
const defaultGifts = [
  {
    id: 'gift_sticker',
    name: 'Bộ Sticker Tư Duy Tích Cực',
    description: 'Sticker trang trí vở học tập dành cho học sinh chăm tự suy nghĩ.',
    cost_chestnuts: 6,
    category: 'Văn phòng phẩm',
  },
  {
    id: 'gift_highlighter',
    name: 'Bút Đánh Dấu Ghi Chú',
    description: 'Bút highlight màu dịu giúp đánh dấu ý chính trong sổ tay ôn tập.',
    cost_chestnuts: 12,
    category: 'Văn phòng phẩm',
  },
  {
    id: 'gift_notebook',
    name: 'Sổ Tay Ghi Chép Mini',
    description: 'Cuốn sổ nhỏ gọn để tổng hợp công thức và lỗi sai hay gặp.',
    cost_chestnuts: 20,
    category: 'Học tập',
  },
  {
    id: 'gift_bonus_ticket',
    name: 'Phiếu Ưu Tiên Chọn Nhóm Ôn Tập',
    description: 'Đổi quyền ưu tiên chọn chủ đề thảo luận hoặc nhóm học trên lớp.',
    cost_chestnuts: 28,
    category: 'Đặc quyền lớp',
  },
  {
    id: 'gift_star_pin',
    name: 'Huy Hiệu Ngôi Sao Tự Học',
    description: 'Huy hiệu cài cặp vinh danh học sinh rèn luyện tư duy độc lập.',
    cost_chestnuts: 35,
    category: 'Vinh danh',
  },
];

const insertGiftStmt = db.prepare(`
  INSERT OR IGNORE INTO gifts (id, name, description, cost_chestnuts, category, active)
  VALUES (?, ?, ?, ?, ?, 1)
`);
for (const g of defaultGifts) {
  insertGiftStmt.run(g.id, g.name, g.description, g.cost_chestnuts, g.category);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

export function getRankLabel(points: number): string {
  if (points >= 300) return 'Nhà Tư Duy Bậc Thầy';
  if (points >= 150) return 'Người Dẫn Đường';
  if (points >= 60) return 'Chiến Binh Tự Lực';
  if (points >= 20) return 'Người Khám Phá';
  return 'Tân Binh Tư Duy';
}

export function mapUserRow(row: Record<string, unknown>): AuthUser {
  const points = Number(row.points ?? 0);
  return {
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name),
    role: row.role as UserRole,
    className: String(row.class_name ?? 'Lớp 9A'),
    points,
    chestnuts: Number(row.chestnuts ?? 0),
    rankLabel: getRankLabel(points),
  };
}

// Seed Demo Data for Teacher Dashboard (6-10 students) if students table has < 4 users
function seedDemoDataIfNeeded() {
  const studentCountRes = db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'student'`).get() as { cnt: number };
  if (studentCountRes.cnt >= 5) return;

  const nowIso = new Date().toISOString();
  const demoTeacherId = crypto.randomUUID();
  const hashedTeacherPass = hashPassword('admin123');

  db.prepare(
    `INSERT OR IGNORE INTO users (id, username, display_name, role, class_name, password_hash, points, chestnuts, created_at)
     VALUES (?, 'admin', 'Thầy Nguyễn Văn Đức (GV Demo)', 'teacher', 'Quản lý lớp', ?, 0, 0, ?)`
  ).run(demoTeacherId, hashedTeacherPass, nowIso);

  const demoStudents = [
    { username: 'minhanh', name: 'Nguyễn Minh Anh', class: 'Lớp 9A', pts: 85, nuts: 18, risk: 'Thấp' },
    { username: 'giakhang', name: 'Trần Gia Khang', class: 'Lớp 9A', pts: 45, nuts: 10, risk: 'Cần theo dõi' },
    { username: 'thuha', name: 'Lê Thu Hà', class: 'Lớp 9B', pts: 120, nuts: 26, risk: 'Thấp' },
    { username: 'hoanglong', name: 'Phạm Hoàng Long', class: 'Lớp 9A', pts: 15, nuts: 2, risk: 'Cao' },
    { username: 'baochau', name: 'Vũ Bảo Châu', class: 'Lớp 9B', pts: 95, nuts: 21, risk: 'Thấp' },
    { username: 'ductrung', name: 'Đỗ Đức Trung', class: 'Lớp 9A', pts: 30, nuts: 6, risk: 'Cần theo dõi' },
    { username: 'lanchi', name: 'Hoàng Lan Chi', class: 'Lớp 9B', pts: 110, nuts: 24, risk: 'Thấp' },
    { username: 'quanghuy', name: 'Nguyễn Quang Huy', class: 'Lớp 9A', pts: 20, nuts: 1, risk: 'Cao' },
  ];

  const hashedStudentPass = hashPassword('demo123');
  for (const ds of demoStudents) {
    const studentId = crypto.randomUUID();
    db.prepare(
      `INSERT OR IGNORE INTO users (id, username, display_name, role, class_name, password_hash, points, chestnuts, created_at)
       VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?)`
    ).run(studentId, ds.username, ds.name, ds.class, hashedStudentPass, ds.pts, ds.nuts, nowIso);

    // Seed behavior events based on risk profile
    const eventTypes = ds.risk === 'Thấp'
      ? ['question', 'self_attempt', 'correct_attempt', 'self_attempt', 'correct_attempt', 'hint_request']
      : ds.risk === 'Cần theo dõi'
        ? ['question', 'hint_request', 'hint_request', 'self_attempt', 'solution_request_granted']
        : ['question', 'solution_request_blocked', 'solution_request_blocked', 'solution_request_granted', 'solution_request_granted'];

    for (const et of eventTypes) {
      db.prepare(
        `INSERT INTO behavior_events (id, user_id, subject, event_type, created_at)
         VALUES (?, ?, 'Toán', ?, ?)`
      ).run(crypto.randomUUID(), studentId, et, nowIso);
    }
  }
}

seedDemoDataIfNeeded();

export function createSession(userId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`
  ).run(tokenHash, userId, expiresAt, now.toISOString());
  return rawToken;
}

export function findUserBySessionToken(rawToken: string): AuthUser | null {
  if (!rawToken) return null;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const nowIso = new Date().toISOString();
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .get(tokenHash, nowIso) as Record<string, unknown> | undefined;

  if (!row) return null;
  return mapUserRow(row);
}

export function revokeSession(rawToken: string): void {
  if (!rawToken) return;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

export function awardStudentPoints(
  userId: string,
  deltaPoints: number,
  deltaChestnuts: number,
  reason: string
): AuthUser | null {
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE users SET points = MAX(0, points + ?), chestnuts = MAX(0, chestnuts + ?) WHERE id = ?`
  ).run(deltaPoints, deltaChestnuts, userId);

  db.prepare(
    `INSERT INTO reward_transactions (id, user_id, delta_points, delta_chestnuts, reason, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), userId, deltaPoints, deltaChestnuts, reason, now);

  const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as
    | Record<string, unknown>
    | undefined;
  return updated ? mapUserRow(updated) : null;
}
