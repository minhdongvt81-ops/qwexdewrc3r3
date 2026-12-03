import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  awardStudentPoints,
  createSession,
  db,
  findUserBySessionToken,
  hashPassword,
  mapUserRow,
  revokeSession,
  verifyPassword,
} from './server/db.ts';
import { generateSocraticTurn } from './server/ai.ts';
import {
  exportTeacherCsv,
  getIsoWeekBounds,
  getLeaderboard,
  getStudentThinkingJournal,
  getTeacherDashboard,
  getTeacherStudentDetail,
} from './server/analytics.ts';
import { THINKING_QUIZ_BANK } from './server/quizzes.ts';
import { SUBJECT_OPTIONS, type AuthUser, type SubjectOption } from './shared/types.ts';

dotenv.config();

interface AuthedRequest extends Request {
  user?: AuthUser;
  rawToken?: string;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const user = findUserBySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn hoặc chưa đăng nhập.' });
    return;
  }
  req.user = user;
  req.rawToken = token;
  next();
}

function requireStudent(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'student') {
      res.status(403).json({ error: 'Khu vực này chỉ dành cho tài khoản học sinh.' });
      return;
    }
    next();
  });
}

function requireTeacher(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'teacher') {
      res.status(403).json({ error: 'Bạn không có quyền truy cập khu vực giáo viên.' });
      return;
    }
    next();
  });
}

function isAdminPasscodeSetInEnv(): boolean {
  const val = process.env.ADMIN_PASSCODE?.trim();
  return Boolean(val && val.length > 0);
}

function verifyEnvAdminPasscode(inputPass: string): boolean {
  const expected = process.env.ADMIN_PASSCODE?.trim() ?? '';
  if (!expected) return false;
  const h1 = crypto.createHash('sha256').update(inputPass).digest();
  const h2 = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(h1, h2);
}

function normalizeSubject(val: unknown): SubjectOption {
  const str = typeof val === 'string' ? val.trim() : '';
  return SUBJECT_OPTIONS.includes(str as SubjectOption) ? (str as SubjectOption) : 'Chung';
}

function mapAiErrorMessage(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'MISSING_GEMINI_KEY') {
    return {
      status: 503,
      message: 'Hệ thống AI chưa được cấu hình khóa API (GEMINI_API_KEY). Vui lòng liên hệ đội kỹ thuật.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Hệ thống AI đang có nhiều lượt hỏi cùng lúc. Em vui lòng chờ vài giây rồi thử gửi lại nhé.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 502,
      message: 'Khóa kết nối AI hiện chưa hợp lệ. Vui lòng báo giáo viên hoặc kỹ thuật viên kiểm tra lại.',
    };
  }
  return {
    status: 502,
    message: 'AI phản hồi chậm hoặc mất kết nối tạm thời. Em hãy nhấn gửi lại sau ít giây nhé.',
  };
}

// ---------------------------------------------------------------------------
// Auth Routes
// ---------------------------------------------------------------------------

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/auth/demo-login', (req, res) => {
  const role = req.body?.role === 'teacher' ? 'teacher' : 'student';
  let targetUserRow: Record<string, unknown> | undefined;

  if (role === 'teacher') {
    targetUserRow = db.prepare(`SELECT * FROM users WHERE role = 'teacher' LIMIT 1`).get() as Record<string, unknown> | undefined;
    if (!targetUserRow) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO users (id, username, display_name, role, class_name, password_hash, points, chestnuts, created_at)
         VALUES (?, 'admin', 'Thầy Nguyễn Văn Đức (GV Demo)', 'teacher', 'Quản lý lớp', ?, 0, 0, ?)`
      ).run(id, hashPassword('demo123'), now);
      targetUserRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
    }
  } else {
    targetUserRow = db.prepare(`SELECT * FROM users WHERE role = 'student' LIMIT 1`).get() as Record<string, unknown> | undefined;
    if (!targetUserRow) {
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO users (id, username, display_name, role, class_name, password_hash, points, chestnuts, created_at)
         VALUES (?, 'hocsinh_demo', 'Nguyễn Minh Anh (Demo)', 'student', 'Lớp 9A', ?, 45, 10, ?)`
      ).run(id, hashPassword('demo123'), now);
      targetUserRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
    }
  }

  const user = mapUserRow(targetUserRow);
  const token = createSession(user.id);
  res.json({ token, user });
});

app.get('/api/auth/admin-status', (_req, res) => {
  const adminRow = db.prepare(`SELECT id FROM users WHERE role = 'teacher' LIMIT 1`).get();
  const usingEnvPasscode = isAdminPasscodeSetInEnv();
  res.json({
    adminConfigured: usingEnvPasscode || Boolean(adminRow),
    usingEnvPasscode,
  });
});

app.post('/api/auth/claim-admin', (req, res) => {
  if (isAdminPasscodeSetInEnv()) {
    res.status(409).json({
      error: 'Mật khẩu quản trị đã được cấu hình qua biến môi trường. Vui lòng đăng nhập bình thường.',
    });
    return;
  }

  const existing = db.prepare(`SELECT id FROM users WHERE role = 'teacher' LIMIT 1`).get();
  if (existing) {
    res.status(409).json({
      error: 'Tài khoản Giáo viên (admin) đã được khởi tạo trước đó. Vui lòng đăng nhập.',
    });
    return;
  }

  const displayName = typeof req.body?.displayName === 'string' && req.body.displayName.trim()
    ? req.body.displayName.trim().slice(0, 60)
    : 'Giáo viên Quản lý';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (password.length < 6) {
    res.status(400).json({ error: 'Mật khẩu giáo viên cần có ít nhất 6 ký tự.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, username, display_name, role, class_name, password_hash, points, chestnuts, created_at)
     VALUES (?, 'admin', ?, 'teacher', 'Quản lý lớp', ?, 0, 0, ?)`
  ).run(id, displayName, hashPassword(password), now);

  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
  const user = mapUserRow(row);
  const token = createSession(user.id);
  res.status(201).json({ token, user });
});

app.post('/api/auth/register', (req, res) => {
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
  const className = typeof req.body?.className === 'string' && req.body.className.trim()
    ? req.body.className.trim().slice(0, 30)
    : 'Lớp 9A';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!rawUsername || !displayName || !password) {
    res.status(400).json({ error: 'Vui lòng điền đầy đủ họ tên, tên đăng nhập và mật khẩu.' });
    return;
  }
  if (!/^[a-z0-9_.-]{3,30}$/.test(rawUsername)) {
    res.status(400).json({
      error: 'Tên đăng nhập dài 3–30 ký tự, chỉ gồm chữ thường không dấu, số hoặc dấu gạch dưới.',
    });
    return;
  }
  if (rawUsername === 'admin') {
    res.status(400).json({ error: 'Tên đăng nhập "admin" dành riêng cho tài khoản giáo viên.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Mật khẩu cần có ít nhất 6 ký tự.' });
    return;
  }

  const dup = db.prepare(`SELECT id FROM users WHERE username = ?`).get(rawUsername);
  if (dup) {
    res.status(409).json({ error: 'Tên đăng nhập này đã có người dùng. Em hãy chọn tên khác nhé.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, username, display_name, role, class_name, password_hash, points, chestnuts, created_at)
     VALUES (?, ?, ?, 'student', ?, ?, 0, 0, ?)`
  ).run(id, rawUsername, displayName.slice(0, 60), className, hashPassword(password), now);

  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
  const user = mapUserRow(row);
  const token = createSession(user.id);
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const loginPortal = req.body?.portal === 'teacher' ? 'teacher' : 'student';

  if (!rawUsername || !password) {
    res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
    return;
  }

  // Teacher / admin login path
  if (rawUsername === 'admin' || loginPortal === 'teacher') {
    if (isAdminPasscodeSetInEnv() && rawUsername === 'admin') {
      if (!verifyEnvAdminPasscode(password)) {
        res.status(401).json({ error: 'Sai mật khẩu tài khoản giáo viên.' });
        return;
      }
      let adminRow = db.prepare(`SELECT * FROM users WHERE username = 'admin' AND role = 'teacher'`).get() as
        | Record<string, unknown>
        | undefined;
      if (!adminRow) {
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        db.prepare(
          `INSERT INTO users (id, username, display_name, role, class_name, password_hash, points, chestnuts, created_at)
           VALUES (?, 'admin', 'Giáo viên Quản lý', 'teacher', 'Quản lý lớp', ?, 0, 0, ?)`
        ).run(id, hashPassword(password), now);
        adminRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown>;
      }
      const user = mapUserRow(adminRow);
      const token = createSession(user.id);
      res.json({ token, user });
      return;
    }

    const teacherRow = db
      .prepare(`SELECT * FROM users WHERE username = ? AND role = 'teacher'`)
      .get(rawUsername) as Record<string, unknown> | undefined;

    if (!teacherRow || !verifyPassword(password, String(teacherRow.password_hash))) {
      res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu giáo viên không đúng.' });
      return;
    }

    const user = mapUserRow(teacherRow);
    const token = createSession(user.id);
    res.json({ token, user });
    return;
  }

  // Student login path
  const studentRow = db
    .prepare(`SELECT * FROM users WHERE username = ? AND role = 'student'`)
    .get(rawUsername) as Record<string, unknown> | undefined;

  if (!studentRow || !verifyPassword(password, String(studentRow.password_hash))) {
    res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu. Em vui lòng kiểm tra lại nhé.' });
    return;
  }

  const user = mapUserRow(studentRow);
  const token = createSession(user.id);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.rawToken) {
    revokeSession(req.rawToken);
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Student Chat & AI Tutor Routes
// ---------------------------------------------------------------------------

function mapConversationRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    title: String(r.title),
    subject: String(r.subject) as SubjectOption,
    mode: r.mode as 'chat' | 'tutor',
    currentStep: Number(r.current_step ?? 1),
    selfAttemptCount: Number(r.self_attempt_count ?? 0),
    correctAttemptCount: Number(r.correct_attempt_count ?? 0),
    hintCount: Number(r.hint_count ?? 0),
    solutionUnlocked: Number(r.solution_unlocked) === 1,
    earlySolutionAttempts: Number(r.early_solution_attempts ?? 0),
    pendingCheckQuestion: r.pending_check_question ? String(r.pending_check_question) : null,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapMessageRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    conversationId: String(r.conversation_id),
    sender: r.sender as 'student' | 'assistant' | 'system',
    actionType: String(r.action_type),
    content: String(r.content),
    imageDataUrl: r.image_data_url ? String(r.image_data_url) : null,
    isCorrect: r.is_correct === null || r.is_correct === undefined ? null : Number(r.is_correct) === 1,
    rewardPoints: Number(r.reward_points ?? 0),
    rewardChestnuts: Number(r.reward_chestnuts ?? 0),
    createdAt: String(r.created_at),
  };
}

app.get('/api/conversations', requireStudent, (req: AuthedRequest, res) => {
  const modeFilter = req.query.mode === 'tutor' ? 'tutor' : req.query.mode === 'chat' ? 'chat' : null;
  const rows = (
    modeFilter
      ? db
          .prepare(`SELECT * FROM conversations WHERE user_id = ? AND mode = ? ORDER BY updated_at DESC`)
          .all(req.user!.id, modeFilter)
      : db.prepare(`SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC`).all(req.user!.id)
  ) as Array<Record<string, unknown>>;

  res.json({ conversations: rows.map(mapConversationRow) });
});

app.post('/api/conversations', requireStudent, (req: AuthedRequest, res) => {
  const id = crypto.randomUUID();
  const subject = normalizeSubject(req.body?.subject);
  const mode = req.body?.mode === 'tutor' ? 'tutor' : 'chat';
  const title =
    typeof req.body?.title === 'string' && req.body.title.trim()
      ? req.body.title.trim().slice(0, 80)
      : mode === 'tutor'
        ? `Phiên AI Tutor (${subject})`
        : 'Cuộc trò chuyện mới';
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO conversations (id, user_id, title, subject, mode, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, req.user!.id, title, subject, mode, now, now);

  const row = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(id) as Record<string, unknown>;
  res.status(201).json({ conversation: mapConversationRow(row) });
});

app.get('/api/conversations/:id', requireStudent, (req: AuthedRequest, res) => {
  const conv = db
    .prepare(`SELECT * FROM conversations WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;

  if (!conv) {
    res.status(404).json({ error: 'Không tìm thấy cuộc trò chuyện này.' });
    return;
  }

  const msgRows = db
    .prepare(`SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC`)
    .all(req.params.id) as Array<Record<string, unknown>>;

  res.json({
    conversation: mapConversationRow(conv),
    messages: msgRows.map(mapMessageRow),
  });
});

app.post('/api/chat/turn', requireStudent, async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const actionRaw = typeof req.body?.action === 'string' ? req.body.action : 'message';
  const action = (['message', 'hint', 'continue', 'solution'].includes(actionRaw)
    ? actionRaw
    : 'message') as 'message' | 'hint' | 'continue' | 'solution';
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const imageDataUrl =
    typeof req.body?.imageDataUrl === 'string' && req.body.imageDataUrl.startsWith('data:image/')
      ? req.body.imageDataUrl
      : null;
  const requestedSubject = normalizeSubject(req.body?.subject);
  const mode = req.body?.mode === 'tutor' ? 'tutor' : 'chat';

  if (imageDataUrl && imageDataUrl.length > 5_200_000) {
    res.status(400).json({ error: 'Ảnh bài tập quá lớn (tối đa khoảng 3.5MB). Em hãy chọn ảnh gọn hơn nhé.' });
    return;
  }

  if (action === 'message' && !text && !imageDataUrl) {
    res.status(400).json({ error: 'Em hãy nhập câu hỏi hoặc tải lên ảnh bài tập trước khi gửi nhé.' });
    return;
  }

  let conversationId = typeof req.body?.conversationId === 'string' ? req.body.conversationId : '';
  let convRow = conversationId
    ? (db
        .prepare(`SELECT * FROM conversations WHERE id = ? AND user_id = ?`)
        .get(conversationId, userId) as Record<string, unknown> | undefined)
    : undefined;

  const now = new Date().toISOString();

  if (!convRow) {
    if (action !== 'message') {
      res.status(400).json({ error: 'Em hãy gửi một bài tập trước khi dùng nút hỗ trợ nhé.' });
      return;
    }
    conversationId = crypto.randomUUID();
    const initialTitle = text ? text.slice(0, 48) : `Ảnh bài tập (${requestedSubject})`;
    db.prepare(
      `INSERT INTO conversations (id, user_id, title, subject, mode, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(conversationId, userId, initialTitle, requestedSubject, mode, now, now);
    convRow = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(conversationId) as Record<
      string,
      unknown
    >;
  }

  const conv = mapConversationRow(convRow);
  const existingMessages = db
    .prepare(`SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC`)
    .all(conversationId) as Array<Record<string, unknown>>;

  const isFirstStudentTurn = existingMessages.filter((m) => m.sender === 'student').length === 0;

  // Enforce "Xem lời giải" gate strictly on the server!
  if (action === 'solution' && conv.selfAttemptCount < 1) {
    const blockedAt = new Date().toISOString();
    const studentActionMsgId = crypto.randomUUID();
    const blockMsgId = crypto.randomUUID();

    db.prepare(
      `INSERT INTO messages (id, conversation_id, user_id, sender, action_type, content, created_at)
       VALUES (?, ?, ?, 'student', 'solution', ?, ?)`
    ).run(studentActionMsgId, conversationId, userId, 'Em muốn xem lời giải chi tiết.', blockedAt);

    const checkPrompt = conv.pendingCheckQuestion
      ? `\n\nCâu hỏi ngắn dành cho em: ${conv.pendingCheckQuestion}`
      : '';
    const blockText =
      `Em xin lời giải hơi sớm rồi! Để nhớ bài lâu hơn, em hãy thử viết hướng làm, phép tính đầu tiên, hoặc trả lời câu hỏi gợi ý trước nhé. Chỉ cần có ít nhất 1 lần tự thử là nút Xem lời giải sẽ mở ngay.${checkPrompt}`;

    db.prepare(
      `INSERT INTO messages (id, conversation_id, user_id, sender, action_type, content, created_at)
       VALUES (?, ?, ?, 'system', 'solution_blocked', ?, ?)`
    ).run(blockMsgId, conversationId, userId, blockText, new Date(Date.now() + 5).toISOString());

    db.prepare(
      `UPDATE conversations SET early_solution_attempts = early_solution_attempts + 1, updated_at = ? WHERE id = ?`
    ).run(blockedAt, conversationId);

    db.prepare(
      `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
       VALUES (?, ?, ?, ?, 'solution_request_blocked', ?)`
    ).run(crypto.randomUUID(), userId, conversationId, conv.subject, blockedAt);

    const updatedConv = db
      .prepare(`SELECT * FROM conversations WHERE id = ?`)
      .get(conversationId) as Record<string, unknown>;
    const allMsgs = db
      .prepare(`SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC`)
      .all(conversationId) as Array<Record<string, unknown>>;

    res.json({
      blockedSolution: true,
      rewardNotice: null,
      user: req.user,
      conversation: mapConversationRow(updatedConv),
      messages: allMsgs.map(mapMessageRow),
    });
    return;
  }

  // Call Gemini AI Socratic engine
  let aiResult;
  try {
    const aiActionType =
      action === 'message'
        ? isFirstStudentTurn
          ? 'question'
          : conv.mode === 'tutor'
            ? 'tutor_step'
            : 'message'
        : action;

    aiResult = await generateSocraticTurn({
      actionType: aiActionType,
      subject: conv.subject === 'Chung' ? requestedSubject : conv.subject,
      mode: conv.mode,
      currentStep: conv.currentStep,
      selfAttemptCount: conv.selfAttemptCount,
      pendingCheckQuestion: conv.pendingCheckQuestion,
      history: existingMessages.map((m) => ({
        sender: m.sender as 'student' | 'assistant' | 'system',
        content: String(m.content),
        imageDataUrl: m.image_data_url ? String(m.image_data_url) : null,
      })),
      latestText: text,
      latestImageDataUrl: imageDataUrl,
    });
  } catch (err) {
    const mapped = mapAiErrorMessage(err);
    res.status(mapped.status).json({ error: mapped.message });
    return;
  }

  const t1 = new Date().toISOString();
  const t2 = new Date(Date.now() + 10).toISOString();
  const effectiveSubject = conv.subject === 'Chung' ? aiResult.detectedSubject : conv.subject;

  // Save student message
  let studentDisplayText = text;
  let studentActionType = 'question';
  if (action === 'hint') {
    studentDisplayText = 'Em xin thêm một gợi ý cho bước này ạ.';
    studentActionType = 'hint';
  } else if (action === 'continue') {
    studentDisplayText = 'Em muốn tiếp tục sang bước tiếp theo ạ.';
    studentActionType = 'continue';
  } else if (action === 'solution') {
    studentDisplayText = 'Em đã tự thử rồi, cho em xem lời giải chi tiết để đối chiếu nhé.';
    studentActionType = 'solution';
  } else if (!isFirstStudentTurn) {
    studentActionType = aiResult.studentAttemptDetected ? 'attempt' : 'question';
  }

  const studentMsgId = crypto.randomUUID();
  db.prepare(
    `INSERT INTO messages (id, conversation_id, user_id, sender, action_type, content, image_data_url, is_correct, created_at)
     VALUES (?, ?, ?, 'student', ?, ?, ?, ?, ?)`
  ).run(
    studentMsgId,
    conversationId,
    userId,
    studentActionType,
    studentDisplayText || 'Ảnh bài tập đính kèm',
    imageDataUrl,
    aiResult.studentAttemptDetected ? (aiResult.attemptIsCorrect ? 1 : 0) : null,
    t1
  );

  // Determine real behavior events and rewards
  let rewardPoints = 0;
  let rewardChestnuts = 0;
  let rewardNotice: string | null = null;
  let newSelfAttempts = conv.selfAttemptCount;
  let newCorrectAttempts = conv.correctAttemptCount;
  let newHints = conv.hintCount;
  let newStep = conv.currentStep;
  let newSolutionUnlocked = conv.solutionUnlocked;

  if (action === 'message') {
    if (isFirstStudentTurn) {
      db.prepare(
        `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
         VALUES (?, ?, ?, ?, 'question', ?)`
      ).run(crypto.randomUUID(), userId, conversationId, effectiveSubject, t1);
    }

    if (aiResult.studentAttemptDetected && text.length >= 2) {
      newSelfAttempts += 1;
      db.prepare(
        `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
         VALUES (?, ?, ?, ?, 'self_attempt', ?)`
      ).run(crypto.randomUUID(), userId, conversationId, effectiveSubject, t1);

      rewardPoints += 15;
      rewardChestnuts += 3;

      if (aiResult.attemptIsCorrect) {
        newCorrectAttempts += 1;
        db.prepare(
          `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
           VALUES (?, ?, ?, ?, 'correct_attempt', ?)`
        ).run(crypto.randomUUID(), userId, conversationId, effectiveSubject, t1);
        rewardPoints += 5;
        rewardChestnuts += 1;
        rewardNotice = `Tuyệt vời! Em tự suy nghĩ đúng hướng (+${rewardPoints} điểm, +${rewardChestnuts} hạt dẻ).`;
      } else {
        rewardNotice = `Rất đáng khen vì em đã chủ động tự thử trước (+${rewardPoints} điểm, +${rewardChestnuts} hạt dẻ).`;
      }
      newStep += 1;
    } else if (isFirstStudentTurn) {
      // First question logged cleanly; encourage trying first
      rewardPoints += 2;
      rewardNotice = 'Đã ghi nhận bài tập mới! Em thử bước đầu để nhận thêm hạt dẻ nhé (+2 điểm).';
    }
  } else if (action === 'hint') {
    newHints += 1;
    db.prepare(
      `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
       VALUES (?, ?, ?, ?, 'hint_request', ?)`
    ).run(crypto.randomUUID(), userId, conversationId, effectiveSubject, t1);
  } else if (action === 'continue') {
    newStep += 1;
    db.prepare(
      `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
       VALUES (?, ?, ?, ?, 'continue_request', ?)`
    ).run(crypto.randomUUID(), userId, conversationId, effectiveSubject, t1);
  } else if (action === 'solution') {
    newSolutionUnlocked = true;
    db.prepare(
      `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
       VALUES (?, ?, ?, ?, 'solution_request_granted', ?)`
    ).run(crypto.randomUUID(), userId, conversationId, effectiveSubject, t1);
  }

  let updatedUser = req.user!;
  if (rewardPoints > 0 || rewardChestnuts > 0) {
    const resUser = awardStudentPoints(
      userId,
      rewardPoints,
      rewardChestnuts,
      aiResult.attemptIsCorrect
        ? 'Tự thử đúng hướng trong AI Chat'
        : aiResult.studentAttemptDetected
          ? 'Chủ động tự thử giải bài'
          : 'Bắt đầu phiên hỏi bài mới'
    );
    if (resUser) updatedUser = resUser;
  }

  const assistantMsgId = crypto.randomUUID();
  const assistantActionType =
    action === 'hint'
      ? 'hint'
      : action === 'continue'
        ? 'continue'
        : action === 'solution'
          ? 'solution'
          : conv.mode === 'tutor'
            ? 'tutor_step'
            : 'message';

  db.prepare(
    `INSERT INTO messages (id, conversation_id, user_id, sender, action_type, content, reward_points, reward_chestnuts, created_at)
     VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, ?)`
  ).run(
    assistantMsgId,
    conversationId,
    userId,
    assistantActionType,
    aiResult.reply,
    rewardPoints,
    rewardChestnuts,
    t2
  );

  const finalTitle =
    isFirstStudentTurn && aiResult.conversationTitle ? aiResult.conversationTitle.slice(0, 80) : conv.title;

  db.prepare(
    `UPDATE conversations
     SET title = ?,
         subject = ?,
         current_step = ?,
         self_attempt_count = ?,
         correct_attempt_count = ?,
         hint_count = ?,
         solution_unlocked = ?,
         pending_check_question = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(
    finalTitle,
    effectiveSubject,
    newStep,
    newSelfAttempts,
    newCorrectAttempts,
    newHints,
    newSolutionUnlocked ? 1 : 0,
    action === 'solution' ? null : aiResult.checkQuestion,
    t2,
    conversationId
  );

  const updatedConv = db
    .prepare(`SELECT * FROM conversations WHERE id = ?`)
    .get(conversationId) as Record<string, unknown>;
  const allMsgs = db
    .prepare(`SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC`)
    .all(conversationId) as Array<Record<string, unknown>>;

  res.json({
    blockedSolution: false,
    rewardNotice,
    suggestNotebookTitle: aiResult.suggestNotebookTitle,
    user: updatedUser,
    conversation: mapConversationRow(updatedConv),
    messages: allMsgs.map(mapMessageRow),
  });
});

// ---------------------------------------------------------------------------
// Student Study Notebook (Sổ tay ôn tập)
// ---------------------------------------------------------------------------

app.get('/api/student/notes', requireStudent, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`SELECT * FROM study_notes WHERE user_id = ? ORDER BY updated_at DESC`)
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    notes: rows.map((r) => ({
      id: String(r.id),
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      subject: String(r.subject) as SubjectOption,
      title: String(r.title),
      content: String(r.content),
      status: r.status as 'todo' | 'in_progress' | 'done',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    })),
  });
});

app.post('/api/student/notes', requireStudent, (req: AuthedRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const subject = normalizeSubject(req.body?.subject);
  const conversationId =
    typeof req.body?.conversationId === 'string' && req.body.conversationId
      ? req.body.conversationId
      : null;

  if (!title || !content) {
    res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung cần ôn tập.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO study_notes (id, user_id, conversation_id, subject, title, content, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'todo', ?, ?)`
  ).run(id, req.user!.id, conversationId, subject, title.slice(0, 120), content.slice(0, 2000), now, now);

  const r = db.prepare(`SELECT * FROM study_notes WHERE id = ?`).get(id) as Record<string, unknown>;
  res.status(201).json({
    note: {
      id: String(r.id),
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      subject: String(r.subject) as SubjectOption,
      title: String(r.title),
      content: String(r.content),
      status: r.status as 'todo' | 'in_progress' | 'done',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    },
  });
});

app.patch('/api/student/notes/:id', requireStudent, (req: AuthedRequest, res) => {
  const status = req.body?.status;
  if (!['todo', 'in_progress', 'done'].includes(status)) {
    res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
    return;
  }
  const existing = db
    .prepare(`SELECT * FROM study_notes WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy ghi chú ôn tập.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`UPDATE study_notes SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?`).run(
    status,
    now,
    req.params.id,
    req.user!.id
  );
  const r = db.prepare(`SELECT * FROM study_notes WHERE id = ?`).get(req.params.id) as Record<string, unknown>;
  res.json({
    note: {
      id: String(r.id),
      conversationId: r.conversation_id ? String(r.conversation_id) : null,
      subject: String(r.subject) as SubjectOption,
      title: String(r.title),
      content: String(r.content),
      status: r.status as 'todo' | 'in_progress' | 'done',
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    },
  });
});

app.delete('/api/student/notes/:id', requireStudent, (req: AuthedRequest, res) => {
  const result = db
    .prepare(`DELETE FROM study_notes WHERE id = ? AND user_id = ?`)
    .run(req.params.id, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Không tìm thấy ghi chú để xóa.' });
    return;
  }
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Thinking Journal (Nhật ký tư duy)
// ---------------------------------------------------------------------------

app.get('/api/student/journal', requireStudent, (req: AuthedRequest, res) => {
  const data = getStudentThinkingJournal(req.user!.id);
  res.json(data);
});

app.post('/api/student/journal/goals', requireStudent, (req: AuthedRequest, res) => {
  const goalText = typeof req.body?.goalText === 'string' ? req.body.goalText.trim() : '';
  const reflectionText = typeof req.body?.reflectionText === 'string' ? req.body.reflectionText.trim() : '';
  if (!goalText) {
    res.status(400).json({ error: 'Em hãy nhập mục tiêu nhỏ cho tuần này nhé.' });
    return;
  }
  const { weekKey } = getIsoWeekBounds();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO journal_goals (id, user_id, week_key, goal_text, reflection_text, completed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(id, req.user!.id, weekKey, goalText.slice(0, 200), reflectionText.slice(0, 500), now, now);

  res.status(201).json(getStudentThinkingJournal(req.user!.id));
});

app.patch('/api/student/journal/goals/:id', requireStudent, (req: AuthedRequest, res) => {
  const existing = db
    .prepare(`SELECT * FROM journal_goals WHERE id = ? AND user_id = ?`)
    .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Không tìm thấy mục tiêu.' });
    return;
  }
  const completed = typeof req.body?.completed === 'boolean' ? (req.body.completed ? 1 : 0) : Number(existing.completed);
  const reflectionText =
    typeof req.body?.reflectionText === 'string'
      ? req.body.reflectionText.trim().slice(0, 500)
      : String(existing.reflection_text ?? '');
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE journal_goals SET completed = ?, reflection_text = ?, updated_at = ? WHERE id = ? AND user_id = ?`
  ).run(completed, reflectionText, now, req.params.id, req.user!.id);

  res.json(getStudentThinkingJournal(req.user!.id));
});

// ---------------------------------------------------------------------------
// Leaderboard & Gift Shop & Mini-game & Survey
// ---------------------------------------------------------------------------

app.get('/api/student/leaderboard', requireStudent, (req: AuthedRequest, res) => {
  res.json({ entries: getLeaderboard(req.user!.id) });
});

app.get('/api/student/gifts', requireStudent, (req: AuthedRequest, res) => {
  const giftRows = db
    .prepare(`SELECT * FROM gifts WHERE active = 1 ORDER BY cost_chestnuts ASC`)
    .all() as Array<Record<string, unknown>>;

  const redemptionRows = db
    .prepare(`SELECT * FROM gift_redemptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const txRows = db
    .prepare(`SELECT * FROM reward_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`)
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    chestnuts: req.user!.chestnuts,
    points: req.user!.points,
    gifts: giftRows.map((g) => ({
      id: String(g.id),
      name: String(g.name),
      description: String(g.description),
      costChestnuts: Number(g.cost_chestnuts),
      category: String(g.category),
    })),
    redemptions: redemptionRows.map((r) => ({
      id: String(r.id),
      giftId: String(r.gift_id),
      giftName: String(r.gift_name),
      costChestnuts: Number(r.cost_chestnuts),
      status: r.status as 'pending' | 'approved',
      note: String(r.note ?? ''),
      createdAt: String(r.created_at),
    })),
    transactions: txRows.map((t) => ({
      id: String(t.id),
      deltaPoints: Number(t.delta_points),
      deltaChestnuts: Number(t.delta_chestnuts),
      reason: String(t.reason),
      createdAt: String(t.created_at),
    })),
  });
});

app.post('/api/student/gifts/redeem', requireStudent, (req: AuthedRequest, res) => {
  const giftId = typeof req.body?.giftId === 'string' ? req.body.giftId : '';
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : '';

  const gift = db
    .prepare(`SELECT * FROM gifts WHERE id = ? AND active = 1`)
    .get(giftId) as Record<string, unknown> | undefined;
  if (!gift) {
    res.status(404).json({ error: 'Phần quà không tồn tại.' });
    return;
  }

  const cost = Number(gift.cost_chestnuts);
  const currentUserRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user!.id) as Record<
    string,
    unknown
  >;
  const currentChestnuts = Number(currentUserRow.chestnuts ?? 0);

  if (currentChestnuts < cost) {
    const missing = cost - currentChestnuts;
    res.status(400).json({
      error: `Em còn thiếu ${missing} hạt dẻ nữa để đổi "${String(gift.name)}". Hãy tự thử giải thêm bài tập trong Chat AI để tích hạt dẻ nhé!`,
    });
    return;
  }

  const now = new Date().toISOString();
  const redemptionId = crypto.randomUUID();

  db.prepare(`UPDATE users SET chestnuts = chestnuts - ? WHERE id = ?`).run(cost, req.user!.id);
  db.prepare(
    `INSERT INTO gift_redemptions (id, user_id, gift_id, gift_name, cost_chestnuts, status, note, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`
  ).run(redemptionId, req.user!.id, String(gift.id), String(gift.name), cost, note, now);

  db.prepare(
    `INSERT INTO reward_transactions (id, user_id, delta_points, delta_chestnuts, reason, created_at)
     VALUES (?, ?, 0, ?, ?, ?)`
  ).run(crypto.randomUUID(), req.user!.id, -cost, `Đổi quà: ${String(gift.name)}`, now);

  const updatedRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user!.id) as Record<
    string,
    unknown
  >;
  res.status(201).json({
    user: mapUserRow(updatedRow),
    message: `Đã gửi yêu cầu đổi "${String(gift.name)}" (-${cost} hạt dẻ).`,
  });
});

app.get('/api/student/game/questions', requireStudent, (req: AuthedRequest, res) => {
  const subject = typeof req.query.subject === 'string' ? req.query.subject : 'Tất cả';
  const pool =
    subject && subject !== 'Tất cả' && subject !== 'Chung'
      ? THINKING_QUIZ_BANK.filter((q) => q.subject === subject)
      : THINKING_QUIZ_BANK;
  const selected = (pool.length >= 3 ? pool : THINKING_QUIZ_BANK).slice(0, 5);
  res.json({
    questions: selected.map(({ id, subject: sub, prompt, options }) => ({
      id,
      subject: sub,
      prompt,
      options,
    })),
  });
});

app.post('/api/student/game/submit', requireStudent, (req: AuthedRequest, res) => {
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const subject = normalizeSubject(req.body?.subject);
  if (answers.length === 0) {
    res.status(400).json({ error: 'Vui lòng chọn đáp án trước khi nộp bài.' });
    return;
  }

  let score = 0;
  const details: Array<{
    id: string;
    correct: boolean;
    correctIndex: number;
    explanation: string;
  }> = [];

  for (const ans of answers) {
    const q = THINKING_QUIZ_BANK.find((item) => item.id === ans?.id);
    if (!q) continue;
    const isCorrect = Number(ans?.selectedIndex) === q.correctIndex;
    if (isCorrect) score += 1;
    details.push({
      id: q.id,
      correct: isCorrect,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    });
  }

  if (details.length === 0) {
    res.status(400).json({ error: 'Không tìm thấy câu hỏi hợp lệ.' });
    return;
  }

  const rewardPoints = score * 5 + 5;
  const rewardChestnuts = score >= 2 ? 2 : 1;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO mini_game_runs (id, user_id, subject, score, total_questions, reward_points, reward_chestnuts, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), req.user!.id, subject, score, details.length, rewardPoints, rewardChestnuts, now);

  db.prepare(
    `INSERT INTO behavior_events (id, user_id, conversation_id, subject, event_type, created_at)
     VALUES (?, ?, NULL, ?, 'quiz_completed', ?)`
  ).run(crypto.randomUUID(), req.user!.id, subject, now);

  const updatedUser = awardStudentPoints(
    req.user!.id,
    rewardPoints,
    rewardChestnuts,
    `Hoàn thành thử thách tư duy (${score}/${details.length} câu đúng)`
  );

  res.json({
    score,
    total: details.length,
    rewardPoints,
    rewardChestnuts,
    details,
    user: updatedUser,
  });
});

app.get('/api/student/survey', requireStudent, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`SELECT * FROM survey_responses WHERE user_id = ? ORDER BY created_at DESC LIMIT 5`)
    .all(req.user!.id) as Array<Record<string, unknown>>;
  res.json({
    responses: rows.map((r) => ({
      id: String(r.id),
      confidenceScore: Number(r.confidence_score),
      selfTryHabit: String(r.self_try_habit),
      helpfulPart: String(r.helpful_part),
      feedbackText: String(r.feedback_text ?? ''),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/student/survey', requireStudent, (req: AuthedRequest, res) => {
  const confidenceScore = Number(req.body?.confidenceScore);
  const selfTryHabit = typeof req.body?.selfTryHabit === 'string' ? req.body.selfTryHabit.trim() : '';
  const helpfulPart = typeof req.body?.helpfulPart === 'string' ? req.body.helpfulPart.trim() : '';
  const feedbackText = typeof req.body?.feedbackText === 'string' ? req.body.feedbackText.trim() : '';

  if (!(confidenceScore >= 1 && confidenceScore <= 5) || !selfTryHabit || !helpfulPart) {
    res.status(400).json({ error: 'Em hãy chọn đầy đủ các mục khảo sát ngắn nhé.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO survey_responses (id, user_id, confidence_score, self_try_habit, helpful_part, feedback_text, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    req.user!.id,
    confidenceScore,
    selfTryHabit.slice(0, 120),
    helpfulPart.slice(0, 120),
    feedbackText.slice(0, 500),
    now
  );

  const updatedUser = awardStudentPoints(req.user!.id, 5, 1, 'Hoàn thành khảo sát thói quen học');
  res.status(201).json({
    user: updatedUser,
    message: 'Cảm ơn em đã chia sẻ! (+5 điểm, +1 hạt dẻ)',
  });
});

// ---------------------------------------------------------------------------
// Teacher Dashboard & Intervention Routes (Strictly Teacher Role Only)
// ---------------------------------------------------------------------------

app.get('/api/teacher/dashboard', requireTeacher, (req: AuthedRequest, res) => {
  const data = getTeacherDashboard({
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    subject: typeof req.query.subject === 'string' ? req.query.subject : undefined,
    risk: typeof req.query.risk === 'string' ? req.query.risk : undefined,
  });
  res.json(data);
});

app.get('/api/teacher/students/:id', requireTeacher, (req: AuthedRequest, res) => {
  const detail = getTeacherStudentDetail(String(req.params.id), {
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    subject: typeof req.query.subject === 'string' ? req.query.subject : undefined,
  });
  if (!detail) {
    res.status(404).json({ error: 'Không tìm thấy học sinh này.' });
    return;
  }
  res.json(detail);
});

app.post('/api/teacher/students/:id/notes', requireTeacher, (req: AuthedRequest, res) => {
  const studentId = String(req.params.id);
  const student = db.prepare(`SELECT id FROM users WHERE id = ? AND role = 'student'`).get(studentId);
  if (!student) {
    res.status(404).json({ error: 'Không tìm thấy học sinh này.' });
    return;
  }

  const planNote = typeof req.body?.planNote === 'string' ? req.body.planNote.trim() : '';
  const focusLevel = ['Thấp', 'Cần theo dõi', 'Cao'].includes(req.body?.focusLevel)
    ? req.body.focusLevel
    : 'Cần theo dõi';

  if (!planNote) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung ghi chú hỗ trợ.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO teacher_notes (id, student_id, teacher_id, plan_note, focus_level, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), studentId, req.user!.id, planNote.slice(0, 1000), focusLevel, now);

  const detail = getTeacherStudentDetail(studentId, {
    from: typeof req.body?.from === 'string' ? req.body.from : undefined,
    to: typeof req.body?.to === 'string' ? req.body.to : undefined,
    subject: typeof req.body?.subject === 'string' ? req.body.subject : undefined,
  });
  res.status(201).json(detail);
});

app.get('/api/teacher/export', requireTeacher, (req: AuthedRequest, res) => {
  const csv = exportTeacherCsv({
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
    subject: typeof req.query.subject === 'string' ? req.query.subject : undefined,
    risk: typeof req.query.risk === 'string' ? req.query.risk : undefined,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="thinkbridge-bao-cao-lop.csv"');
  res.send(csv);
});

// ---------------------------------------------------------------------------
// Frontend Serving (Vite Dev Middleware or Production Dist)
// ---------------------------------------------------------------------------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Chưa build frontend. Hãy chạy npm run build.');
      }
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ThinkBridge server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ThinkBridge server:', err);
  process.exit(1);
});
