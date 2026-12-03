import { db, getRankLabel } from './db.ts';
import type {
  EarnedBadge,
  LeaderboardEntry,
  RiskLevel,
  SubjectOption,
  TeacherDailyPoint,
  TeacherDashboardData,
  TeacherNoteRecord,
  TeacherStudentDetail,
  TeacherStudentMetric,
  ThinkingJournalData,
} from '../shared/types.ts';

export function getIsoWeekBounds(reference = new Date()): {
  weekKey: string;
  weekStartIso: string;
  weekEndIso: string;
  weekStartDate: string;
  weekEndDate: string;
} {
  const d = new Date(reference);
  const day = d.getDay(); // 0 = Sun, 1 = Mon ...
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMon);
  monday.setHours(0, 0, 0, 0);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);

  const yyyy = monday.getFullYear();
  const mm = String(monday.getMonth() + 1).padStart(2, '0');
  const dd = String(monday.getDate()).padStart(2, '0');
  const endMm = String(sunday.getMonth() + 1).padStart(2, '0');
  const endDd = String(sunday.getDate()).padStart(2, '0');

  return {
    weekKey: `${yyyy}-${mm}-${dd}`,
    weekStartIso: monday.toISOString(),
    weekEndIso: sunday.toISOString(),
    weekStartDate: `${yyyy}-${mm}-${dd}`,
    weekEndDate: `${sunday.getFullYear()}-${endMm}-${endDd}`,
  };
}

export function getStudentThinkingJournal(userId: string): ThinkingJournalData {
  const { weekKey, weekStartIso, weekEndIso, weekStartDate, weekEndDate } = getIsoWeekBounds();

  const weekEvents = db
    .prepare(
      `SELECT event_type, created_at FROM behavior_events
       WHERE user_id = ? AND created_at >= ? AND created_at <= ?`
    )
    .all(userId, weekStartIso, weekEndIso) as Array<{ event_type: string; created_at: string }>;

  let weeklyQuestions = 0;
  let weeklySelfAttempts = 0;
  let weeklyCorrectAttempts = 0;
  let weeklyHints = 0;
  let weeklyEarlySolutionBlocks = 0;
  let weeklySolutionsGranted = 0;
  const activeDates = new Set<string>();

  for (const ev of weekEvents) {
    activeDates.add(ev.created_at.slice(0, 10));
    switch (ev.event_type) {
      case 'question':
        weeklyQuestions += 1;
        break;
      case 'self_attempt':
        weeklySelfAttempts += 1;
        break;
      case 'correct_attempt':
        weeklyCorrectAttempts += 1;
        break;
      case 'hint_request':
        weeklyHints += 1;
        break;
      case 'solution_request_blocked':
        weeklyEarlySolutionBlocks += 1;
        break;
      case 'solution_request_granted':
        weeklySolutionsGranted += 1;
        break;
    }
  }

  // Count how many conversations started/active this week had at least 1 self-attempt
  const convStats = db
    .prepare(
      `SELECT COUNT(*) as total_convs,
              SUM(CASE WHEN self_attempt_count > 0 THEN 1 ELSE 0 END) as tried_convs
       FROM conversations
       WHERE user_id = ? AND updated_at >= ? AND updated_at <= ?`
    )
    .get(userId, weekStartIso, weekEndIso) as { total_convs: number; tried_convs: number | null };

  const totalConvs = Number(convStats?.total_convs ?? 0);
  const triedConvs = Number(convStats?.tried_convs ?? 0);
  const triedBeforeAskingRate =
    totalConvs > 0 ? Math.round((triedConvs / totalConvs) * 100) : null;

  const goalsRows = db
    .prepare(
      `SELECT * FROM journal_goals WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const goals = goalsRows.map((r) => ({
    id: String(r.id),
    weekKey: String(r.week_key),
    goalText: String(r.goal_text),
    reflectionText: String(r.reflection_text ?? ''),
    completed: Number(r.completed) === 1,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));

  // All-time counts for real earned badges
  const userRow = db.prepare(`SELECT points FROM users WHERE id = ?`).get(userId) as
    | { points: number }
    | undefined;
  const totalPoints = Number(userRow?.points ?? 0);

  const allEvents = db
    .prepare(`SELECT event_type, created_at FROM behavior_events WHERE user_id = ?`)
    .all(userId) as Array<{ event_type: string; created_at: string }>;

  let allSelfAttempts = 0;
  let allCorrect = 0;
  const allDays = new Set<string>();
  for (const e of allEvents) {
    allDays.add(e.created_at.slice(0, 10));
    if (e.event_type === 'self_attempt') allSelfAttempts += 1;
    if (e.event_type === 'correct_attempt') allCorrect += 1;
  }

  const badges: EarnedBadge[] = [
    {
      id: 'badge_first_try',
      title: 'Bước Tự Lực Đầu Tiên',
      description: 'Tự thử nêu hướng làm trước khi xem lời giải ít nhất 1 lần.',
      earned: allSelfAttempts >= 1,
      progressText: `${Math.min(allSelfAttempts, 1)}/1 lần tự thử`,
    },
    {
      id: 'badge_thinker_5',
      title: 'Người Kiên Trì',
      description: 'Hoàn thành 5 lần tự suy nghĩ và thử trả lời với AI.',
      earned: allSelfAttempts >= 5,
      progressText: `${Math.min(allSelfAttempts, 5)}/5 lần tự thử`,
    },
    {
      id: 'badge_accuracy_3',
      title: 'Tư Duy Chuẩn Xác',
      description: 'Có ít nhất 3 lần tự thử đúng hướng hoặc đúng đáp án.',
      earned: allCorrect >= 3,
      progressText: `${Math.min(allCorrect, 3)}/3 lần đúng`,
    },
    {
      id: 'badge_points_50',
      title: 'Tích Lũy 50 Điểm',
      description: 'Đạt từ 50 điểm tư duy nhờ học tập chủ động.',
      earned: totalPoints >= 50,
      progressText: `${Math.min(totalPoints, 50)}/50 điểm`,
    },
    {
      id: 'badge_streak_3',
      title: 'Nhịp Học Đều Đặn',
      description: 'Tham gia hỏi bài và tư duy trên hệ thống trong 3 ngày khác nhau.',
      earned: allDays.size >= 3,
      progressText: `${Math.min(allDays.size, 3)}/3 ngày`,
    },
  ];

  return {
    weekStart: weekStartDate,
    weekEnd: weekEndDate,
    weeklyQuestions,
    weeklySelfAttempts,
    weeklyCorrectAttempts,
    weeklyHints,
    weeklyEarlySolutionBlocks,
    weeklySolutionsGranted,
    triedBeforeAskingRate,
    activeDaysThisWeek: activeDates.size,
    goals,
    badges,
  };
}

export function getLeaderboard(currentUserId: string): LeaderboardEntry[] {
  const rows = db
    .prepare(
      `SELECT u.id, u.display_name, u.class_name, u.points, u.chestnuts,
              (SELECT COUNT(*) FROM behavior_events be WHERE be.user_id = u.id AND be.event_type = 'self_attempt') as self_attempts
       FROM users u
       WHERE u.role = 'student'
       ORDER BY u.points DESC, self_attempts DESC, u.created_at ASC
       LIMIT 50`
    )
    .all() as Array<Record<string, unknown>>;

  return rows.map((r, idx) => {
    const points = Number(r.points ?? 0);
    return {
      rank: idx + 1,
      userId: String(r.id),
      displayName: String(r.display_name),
      className: String(r.class_name ?? 'Lớp 9A'),
      points,
      chestnuts: Number(r.chestnuts ?? 0),
      rankLabel: getRankLabel(points),
      selfAttemptCount: Number(r.self_attempts ?? 0),
      isCurrentUser: String(r.id) === currentUserId,
    };
  });
}

function normalizeDateRange(from?: string, to?: string): { fromDate: string; toDate: string; fromIso: string; toIso: string } {
  const today = new Date();
  const defaultTo = today.toISOString().slice(0, 10);
  const thirtyAgo = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000);
  const defaultFrom = thirtyAgo.toISOString().slice(0, 10);

  const validFrom = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : defaultFrom;
  const validTo = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : defaultTo;
  const [fromDate, toDate] = validFrom <= validTo ? [validFrom, validTo] : [validTo, validFrom];

  return {
    fromDate,
    toDate,
    fromIso: `${fromDate}T00:00:00.000Z`,
    toIso: `${toDate}T23:59:59.999Z`,
  };
}

function computeRiskLevel(metrics: {
  questionsCount: number;
  selfAttemptsCount: number;
  hintsCount: number;
  solutionsGrantedCount: number;
  earlySolutionAttemptsCount: number;
  selfAttemptRate: number | null;
}): RiskLevel {
  const totalActions =
    metrics.questionsCount +
    metrics.selfAttemptsCount +
    metrics.hintsCount +
    metrics.solutionsGrantedCount +
    metrics.earlySolutionAttemptsCount;

  if (totalActions === 0) {
    return 'Chưa có dữ liệu';
  }

  if (
    metrics.earlySolutionAttemptsCount >= 2 ||
    (metrics.solutionsGrantedCount + metrics.earlySolutionAttemptsCount > metrics.selfAttemptsCount &&
      metrics.hintsCount + metrics.solutionsGrantedCount >= 3) ||
    (metrics.selfAttemptRate !== null && metrics.selfAttemptRate < 35 && metrics.questionsCount >= 2)
  ) {
    return 'Cao';
  }

  if (
    metrics.earlySolutionAttemptsCount === 1 ||
    (metrics.hintsCount > metrics.selfAttemptsCount * 2 && metrics.hintsCount >= 2) ||
    (metrics.selfAttemptRate !== null && metrics.selfAttemptRate < 65)
  ) {
    return 'Cần theo dõi';
  }

  return 'Thấp';
}

export function getTeacherDashboard(params: {
  from?: string;
  to?: string;
  subject?: string;
  risk?: string;
}): TeacherDashboardData {
  const { fromDate, toDate, fromIso, toIso } = normalizeDateRange(params.from, params.to);
  const subjectFilter = params.subject && params.subject !== 'Tất cả' ? params.subject : 'Tất cả';
  const riskFilter = params.risk && params.risk !== 'Tất cả' ? params.risk : 'Tất cả';

  const studentRows = db
    .prepare(
      `SELECT id, username, display_name, class_name, points, chestnuts
       FROM users WHERE role = 'student' ORDER BY display_name ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const eventQuery =
    subjectFilter === 'Tất cả'
      ? `SELECT user_id, subject, event_type, created_at FROM behavior_events WHERE created_at >= ? AND created_at <= ?`
      : `SELECT user_id, subject, event_type, created_at FROM behavior_events WHERE created_at >= ? AND created_at <= ? AND subject = ?`;

  const eventRows = (
    subjectFilter === 'Tất cả'
      ? db.prepare(eventQuery).all(fromIso, toIso)
      : db.prepare(eventQuery).all(fromIso, toIso, subjectFilter)
  ) as Array<{ user_id: string; subject: string; event_type: string; created_at: string }>;

  // Conversation counts in window for accurate selfAttemptRate per conversation/question
  const convQuery =
    subjectFilter === 'Tất cả'
      ? `SELECT user_id, self_attempt_count FROM conversations WHERE updated_at >= ? AND updated_at <= ?`
      : `SELECT user_id, self_attempt_count FROM conversations WHERE updated_at >= ? AND updated_at <= ? AND subject = ?`;

  const convRows = (
    subjectFilter === 'Tất cả'
      ? db.prepare(convQuery).all(fromIso, toIso)
      : db.prepare(convQuery).all(fromIso, toIso, subjectFilter)
  ) as Array<{ user_id: string; self_attempt_count: number }>;

  // Latest note per student
  const notesRows = db
    .prepare(
      `SELECT student_id, plan_note, created_at FROM teacher_notes ORDER BY created_at DESC`
    )
    .all() as Array<{ student_id: string; plan_note: string; created_at: string }>;

  const latestNoteByStudent = new Map<string, string>();
  for (const n of notesRows) {
    if (!latestNoteByStudent.has(n.student_id)) {
      latestNoteByStudent.set(n.student_id, n.plan_note);
    }
  }

  const perStudentEvents = new Map<string, typeof eventRows>();
  for (const ev of eventRows) {
    const arr = perStudentEvents.get(ev.user_id) ?? [];
    arr.push(ev);
    perStudentEvents.set(ev.user_id, arr);
  }

  const perStudentConvs = new Map<string, { total: number; tried: number }>();
  for (const c of convRows) {
    const stat = perStudentConvs.get(c.user_id) ?? { total: 0, tried: 0 };
    stat.total += 1;
    if (Number(c.self_attempt_count) > 0) stat.tried += 1;
    perStudentConvs.set(c.user_id, stat);
  }

  const allStudentMetrics: TeacherStudentMetric[] = studentRows.map((s) => {
    const sid = String(s.id);
    const evs = perStudentEvents.get(sid) ?? [];

    let questionsCount = 0;
    let selfAttemptsCount = 0;
    let correctAttemptsCount = 0;
    let hintsCount = 0;
    let solutionsGrantedCount = 0;
    let earlySolutionAttemptsCount = 0;
    let lastActiveAt: string | null = null;

    for (const ev of evs) {
      if (!lastActiveAt || ev.created_at > lastActiveAt) {
        lastActiveAt = ev.created_at;
      }
      switch (ev.event_type) {
        case 'question':
          questionsCount += 1;
          break;
        case 'self_attempt':
          selfAttemptsCount += 1;
          break;
        case 'correct_attempt':
          correctAttemptsCount += 1;
          break;
        case 'hint_request':
          hintsCount += 1;
          break;
        case 'solution_request_granted':
          solutionsGrantedCount += 1;
          break;
        case 'solution_request_blocked':
          earlySolutionAttemptsCount += 1;
          break;
      }
    }

    const cStat = perStudentConvs.get(sid);
    const selfAttemptRate =
      cStat && cStat.total > 0
        ? Math.round((cStat.tried / cStat.total) * 100)
        : questionsCount > 0
          ? Math.min(100, Math.round((selfAttemptsCount / questionsCount) * 100))
          : null;

    const correctRate =
      selfAttemptsCount > 0 ? Math.round((correctAttemptsCount / selfAttemptsCount) * 100) : null;

    const riskLevel = computeRiskLevel({
      questionsCount,
      selfAttemptsCount,
      hintsCount,
      solutionsGrantedCount,
      earlySolutionAttemptsCount,
      selfAttemptRate,
    });

    return {
      studentId: sid,
      username: String(s.username),
      displayName: String(s.display_name),
      className: String(s.class_name ?? 'Lớp 9A'),
      points: Number(s.points ?? 0),
      chestnuts: Number(s.chestnuts ?? 0),
      questionsCount,
      selfAttemptsCount,
      correctAttemptsCount,
      hintsCount,
      solutionsGrantedCount,
      earlySolutionAttemptsCount,
      selfAttemptRate,
      correctRate,
      riskLevel,
      lastActiveAt,
      latestNote: latestNoteByStudent.get(sid) ?? null,
    };
  });

  // Apply risk filter consistently to overview, trend, priority, and table
  const filteredStudents =
    riskFilter === 'Tất cả'
      ? allStudentMetrics
      : allStudentMetrics.filter((m) => m.riskLevel === riskFilter);

  const filteredStudentIds = new Set(filteredStudents.map((s) => s.studentId));

  // Build daily trend strictly from real events matching all filters
  const dailyMap = new Map<string, TeacherDailyPoint>();
  for (const ev of eventRows) {
    if (!filteredStudentIds.has(ev.user_id)) continue;
    const dateKey = ev.created_at.slice(0, 10);
    const point = dailyMap.get(dateKey) ?? {
      date: dateKey,
      questions: 0,
      selfAttempts: 0,
      hints: 0,
      solutions: 0,
    };
    if (ev.event_type === 'question') point.questions += 1;
    if (ev.event_type === 'self_attempt') point.selfAttempts += 1;
    if (ev.event_type === 'hint_request') point.hints += 1;
    if (ev.event_type === 'solution_request_granted' || ev.event_type === 'solution_request_blocked') {
      point.solutions += 1;
    }
    dailyMap.set(dateKey, point);
  }

  const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  let activeStudents = 0;
  let highRiskCount = 0;
  let watchRiskCount = 0;
  let lowRiskCount = 0;
  let totalQuestions = 0;
  let totalSelfAttempts = 0;
  let totalCorrectAttempts = 0;
  let totalHints = 0;
  let totalSolutionsGranted = 0;
  let totalEarlySolutionBlocks = 0;
  const tryRates: number[] = [];

  for (const m of filteredStudents) {
    if (m.riskLevel !== 'Chưa có dữ liệu') activeStudents += 1;
    if (m.riskLevel === 'Cao') highRiskCount += 1;
    if (m.riskLevel === 'Cần theo dõi') watchRiskCount += 1;
    if (m.riskLevel === 'Thấp') lowRiskCount += 1;
    totalQuestions += m.questionsCount;
    totalSelfAttempts += m.selfAttemptsCount;
    totalCorrectAttempts += m.correctAttemptsCount;
    totalHints += m.hintsCount;
    totalSolutionsGranted += m.solutionsGrantedCount;
    totalEarlySolutionBlocks += m.earlySolutionAttemptsCount;
    if (m.selfAttemptRate !== null) tryRates.push(m.selfAttemptRate);
  }

  const avgSelfAttemptRate =
    tryRates.length > 0
      ? Math.round(tryRates.reduce((acc, v) => acc + v, 0) / tryRates.length)
      : null;

  const avgCorrectRate =
    totalSelfAttempts > 0 ? Math.round((totalCorrectAttempts / totalSelfAttempts) * 100) : null;

  const priorityStudents = [...filteredStudents]
    .filter((s) => s.riskLevel === 'Cao' || s.riskLevel === 'Cần theo dõi')
    .sort((a, b) => {
      const rank = (r: RiskLevel) => (r === 'Cao' ? 0 : r === 'Cần theo dõi' ? 1 : 2);
      return rank(a.riskLevel) - rank(b.riskLevel) || b.earlySolutionAttemptsCount - a.earlySolutionAttemptsCount;
    });

  return {
    filters: {
      from: fromDate,
      to: toDate,
      subject: subjectFilter,
      risk: riskFilter,
    },
    overview: {
      totalStudents: filteredStudents.length,
      activeStudents,
      highRiskCount,
      watchRiskCount,
      lowRiskCount,
      totalQuestions,
      totalSelfAttempts,
      totalHints,
      totalSolutionsGranted,
      totalEarlySolutionBlocks,
      avgSelfAttemptRate,
      avgCorrectRate,
    },
    dailyTrend,
    priorityStudents,
    students: filteredStudents,
  };
}

export function getTeacherStudentDetail(
  studentId: string,
  params: { from?: string; to?: string; subject?: string }
): TeacherStudentDetail | null {
  const dashboard = getTeacherDashboard({ from: params.from, to: params.to, subject: params.subject });
  const studentMetric = dashboard.students.find((s) => s.studentId === studentId);
  if (!studentMetric) return null;

  const { fromIso, toIso } = normalizeDateRange(params.from, params.to);
  const subjectFilter = params.subject && params.subject !== 'Tất cả' ? params.subject : 'Tất cả';

  const convSql =
    subjectFilter === 'Tất cả'
      ? `SELECT c.*,
                (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) as msg_count,
                (SELECT content FROM messages m WHERE m.conversation_id = c.id AND m.sender = 'student' ORDER BY m.created_at ASC LIMIT 1) as first_msg
         FROM conversations c
         WHERE c.user_id = ? AND c.updated_at >= ? AND c.updated_at <= ?
         ORDER BY c.updated_at DESC`
      : `SELECT c.*,
                (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) as msg_count,
                (SELECT content FROM messages m WHERE m.conversation_id = c.id AND m.sender = 'student' ORDER BY m.created_at ASC LIMIT 1) as first_msg
         FROM conversations c
         WHERE c.user_id = ? AND c.updated_at >= ? AND c.updated_at <= ? AND c.subject = ?
         ORDER BY c.updated_at DESC`;

  const convRows = (
    subjectFilter === 'Tất cả'
      ? db.prepare(convSql).all(studentId, fromIso, toIso)
      : db.prepare(convSql).all(studentId, fromIso, toIso, subjectFilter)
  ) as Array<Record<string, unknown>>;

  const conversations = convRows.map((c) => ({
    id: String(c.id),
    title: String(c.title),
    subject: String(c.subject) as SubjectOption,
    mode: c.mode as 'chat' | 'tutor',
    currentStep: Number(c.current_step ?? 1),
    selfAttemptCount: Number(c.self_attempt_count ?? 0),
    correctAttemptCount: Number(c.correct_attempt_count ?? 0),
    hintCount: Number(c.hint_count ?? 0),
    solutionUnlocked: Number(c.solution_unlocked) === 1,
    earlySolutionAttempts: Number(c.early_solution_attempts ?? 0),
    pendingCheckQuestion: c.pending_check_question ? String(c.pending_check_question) : null,
    createdAt: String(c.created_at),
    updatedAt: String(c.updated_at),
    messagesCount: Number(c.msg_count ?? 0),
    firstQuestionSnippet: String(c.first_msg ?? '').slice(0, 120),
  }));

  const noteRows = db
    .prepare(
      `SELECT tn.*, u.display_name as teacher_name
       FROM teacher_notes tn
       JOIN users u ON u.id = tn.teacher_id
       WHERE tn.student_id = ?
       ORDER BY tn.created_at DESC`
    )
    .all(studentId) as Array<Record<string, unknown>>;

  const notes: TeacherNoteRecord[] = noteRows.map((n) => ({
    id: String(n.id),
    studentId: String(n.student_id),
    teacherName: String(n.teacher_name),
    planNote: String(n.plan_note),
    focusLevel: n.focus_level as 'Thấp' | 'Cần theo dõi' | 'Cao',
    createdAt: String(n.created_at),
  }));

  const surveyRows = db
    .prepare(
      `SELECT * FROM survey_responses
       WHERE user_id = ? AND created_at >= ? AND created_at <= ?
       ORDER BY created_at DESC LIMIT 10`
    )
    .all(studentId, fromIso, toIso) as Array<Record<string, unknown>>;

  const recentSurveys = surveyRows.map((sv) => ({
    id: String(sv.id),
    confidenceScore: Number(sv.confidence_score),
    selfTryHabit: String(sv.self_try_habit),
    helpfulPart: String(sv.helpful_part),
    feedbackText: String(sv.feedback_text ?? ''),
    createdAt: String(sv.created_at),
  }));

  return {
    student: studentMetric,
    conversations,
    notes,
    recentSurveys,
  };
}

function escapeCsvCell(val: string | number | null): string {
  const s = val === null || val === undefined ? 'Chưa có dữ liệu' : String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportTeacherCsv(params: {
  from?: string;
  to?: string;
  subject?: string;
  risk?: string;
}): string {
  const data = getTeacherDashboard(params);
  const header = [
    'Họ và tên',
    'Tên đăng nhập',
    'Lớp',
    'Mức rủi ro phụ thuộc AI',
    'Số câu hỏi',
    'Số lần tự thử',
    'Số lần làm đúng',
    'Tỷ lệ tự thử (%)',
    'Tỷ lệ làm đúng (%)',
    'Số lần xin gợi ý',
    'Số lần mở lời giải',
    'Xin lời giải sớm bị chặn',
    'Điểm tích lũy',
    'Hạt dẻ',
    'Ghi chú hỗ trợ gần nhất',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];
  for (const s of data.students) {
    lines.push(
      [
        s.displayName,
        s.username,
        s.className,
        s.riskLevel,
        s.questionsCount,
        s.selfAttemptsCount,
        s.correctAttemptsCount,
        s.selfAttemptRate !== null ? `${s.selfAttemptRate}%` : 'Chưa có dữ liệu',
        s.correctRate !== null ? `${s.correctRate}%` : 'Chưa có dữ liệu',
        s.hintsCount,
        s.solutionsGrantedCount,
        s.earlySolutionAttemptsCount,
        s.points,
        s.chestnuts,
        s.latestNote ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return '\uFEFF' + lines.join('\r\n');
}
