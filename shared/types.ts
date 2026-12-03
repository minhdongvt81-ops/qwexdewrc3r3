export type UserRole = 'student' | 'teacher';

export type SubjectOption =
  | 'Chung'
  | 'Toán'
  | 'Ngữ văn'
  | 'Tiếng Anh'
  | 'Vật lý'
  | 'Hóa học'
  | 'Sinh học'
  | 'Tin học';

export const SUBJECT_OPTIONS: SubjectOption[] = [
  'Chung',
  'Toán',
  'Ngữ văn',
  'Tiếng Anh',
  'Vật lý',
  'Hóa học',
  'Sinh học',
  'Tin học',
];

export type RiskLevel = 'Thấp' | 'Cần theo dõi' | 'Cao' | 'Chưa có dữ liệu';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  className: string;
  points: number;
  chestnuts: number;
  rankLabel: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  subject: SubjectOption;
  mode: 'chat' | 'tutor';
  currentStep: number;
  selfAttemptCount: number;
  correctAttemptCount: number;
  hintCount: number;
  solutionUnlocked: boolean;
  earlySolutionAttempts: number;
  pendingCheckQuestion: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  sender: 'student' | 'assistant' | 'system';
  actionType:
    | 'question'
    | 'attempt'
    | 'hint'
    | 'continue'
    | 'solution'
    | 'solution_blocked'
    | 'check_answer'
    | 'tutor_step';
  content: string;
  imageDataUrl?: string | null;
  isCorrect?: boolean | null;
  rewardPoints: number;
  rewardChestnuts: number;
  createdAt: string;
}

export interface StudyNote {
  id: string;
  conversationId: string | null;
  subject: SubjectOption;
  title: string;
  content: string;
  status: 'todo' | 'in_progress' | 'done';
  createdAt: string;
  updatedAt: string;
}

export interface JournalGoal {
  id: string;
  weekKey: string;
  goalText: string;
  reflectionText: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EarnedBadge {
  id: string;
  title: string;
  description: string;
  earned: boolean;
  progressText: string;
}

export interface ThinkingJournalData {
  weekStart: string;
  weekEnd: string;
  weeklyQuestions: number;
  weeklySelfAttempts: number;
  weeklyCorrectAttempts: number;
  weeklyHints: number;
  weeklyEarlySolutionBlocks: number;
  weeklySolutionsGranted: number;
  triedBeforeAskingRate: number | null;
  activeDaysThisWeek: number;
  goals: JournalGoal[];
  badges: EarnedBadge[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  className: string;
  points: number;
  chestnuts: number;
  rankLabel: string;
  selfAttemptCount: number;
  isCurrentUser: boolean;
}

export interface GiftItem {
  id: string;
  name: string;
  description: string;
  costChestnuts: number;
  category: string;
}

export interface GiftRedemption {
  id: string;
  giftId: string;
  giftName: string;
  costChestnuts: number;
  status: 'pending' | 'approved';
  note: string;
  createdAt: string;
}

export interface RewardTransaction {
  id: string;
  deltaPoints: number;
  deltaChestnuts: number;
  reason: string;
  createdAt: string;
}

export interface TeacherStudentMetric {
  studentId: string;
  username: string;
  displayName: string;
  className: string;
  points: number;
  chestnuts: number;
  questionsCount: number;
  selfAttemptsCount: number;
  correctAttemptsCount: number;
  hintsCount: number;
  solutionsGrantedCount: number;
  earlySolutionAttemptsCount: number;
  selfAttemptRate: number | null;
  correctRate: number | null;
  riskLevel: RiskLevel;
  lastActiveAt: string | null;
  latestNote: string | null;
}

export interface TeacherDailyPoint {
  date: string;
  questions: number;
  selfAttempts: number;
  hints: number;
  solutions: number;
}

export interface TeacherDashboardData {
  filters: {
    from: string;
    to: string;
    subject: string;
    risk: string;
  };
  overview: {
    totalStudents: number;
    activeStudents: number;
    highRiskCount: number;
    watchRiskCount: number;
    lowRiskCount: number;
    totalQuestions: number;
    totalSelfAttempts: number;
    totalHints: number;
    totalSolutionsGranted: number;
    totalEarlySolutionBlocks: number;
    avgSelfAttemptRate: number | null;
    avgCorrectRate: number | null;
  };
  dailyTrend: TeacherDailyPoint[];
  priorityStudents: TeacherStudentMetric[];
  students: TeacherStudentMetric[];
}

export interface TeacherNoteRecord {
  id: string;
  studentId: string;
  teacherName: string;
  planNote: string;
  focusLevel: 'Thấp' | 'Cần theo dõi' | 'Cao';
  createdAt: string;
}

export interface TeacherStudentDetail {
  student: TeacherStudentMetric;
  conversations: Array<
    ConversationSummary & {
      messagesCount: number;
      firstQuestionSnippet: string;
    }
  >;
  notes: TeacherNoteRecord[];
  recentSurveys: Array<{
    id: string;
    confidenceScore: number;
    selfTryHabit: string;
    helpfulPart: string;
    feedbackText: string;
    createdAt: string;
  }>;
}
