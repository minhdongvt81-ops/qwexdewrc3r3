import React, { useEffect, useState } from 'react';
import { Gamepad2, Gift, Trophy, ClipboardCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  SUBJECT_OPTIONS,
  type AuthUser,
  type GiftItem,
  type GiftRedemption,
  type LeaderboardEntry,
  type RewardTransaction,
  type SubjectOption,
} from '../../shared/types';

interface ExploreHubViewProps {
  user: AuthUser;
  onUserUpdate: (u: AuthUser) => void;
}

type ExploreSection = 'shop' | 'leaderboard' | 'game' | 'survey';

interface GameQuestion {
  id: string;
  subject: SubjectOption;
  prompt: string;
  options: string[];
}

export default function ExploreHubView({ user, onUserUpdate }: ExploreHubViewProps) {
  const [section, setSection] = useState<ExploreSection>('shop');

  // Shop state
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [redemptions, setRedemptions] = useState<GiftRedemption[]>([]);
  const [transactions, setTransactions] = useState<RewardTransaction[]>([]);
  const [shopMsg, setShopMsg] = useState<string | null>(null);
  const [shopError, setShopError] = useState<string | null>(null);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  // Leaderboard state
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  // Mini-game state
  const [gameQuestions, setGameQuestions] = useState<GameQuestion[]>([]);
  const [gameAnswers, setGameAnswers] = useState<Record<string, number>>({});
  const [gameResult, setGameResult] = useState<{
    score: number;
    total: number;
    rewardPoints: number;
    rewardChestnuts: number;
    details: Array<{ id: string; correct: boolean; correctIndex: number; explanation: string }>;
  } | null>(null);

  // Survey state
  const [confidenceScore, setConfidenceScore] = useState<number>(4);
  const [selfTryHabit, setSelfTryHabit] = useState('Luôn thử nháp trước khi hỏi AI');
  const [helpfulPart, setHelpfulPart] = useState('Gợi ý từng bước nhỏ');
  const [feedbackText, setFeedbackText] = useState('');
  const [surveyMsg, setSurveyMsg] = useState<string | null>(null);
  const [surveyError, setSurveyError] = useState<string | null>(null);

  async function loadShop() {
    try {
      const res = await apiFetch<{
        gifts: GiftItem[];
        redemptions: GiftRedemption[];
        transactions: RewardTransaction[];
      }>('/api/student/gifts');
      setGifts(res.gifts);
      setRedemptions(res.redemptions);
      setTransactions(res.transactions);
    } catch (err) {
      setShopError(err instanceof Error ? err.message : 'Không tải được cửa hàng quà.');
    }
  }

  async function loadLeaderboard() {
    try {
      const res = await apiFetch<{ entries: LeaderboardEntry[] }>('/api/student/leaderboard');
      setLeaderboard(res.entries);
    } catch {
      // handled silently
    }
  }

  async function loadGame() {
    setGameResult(null);
    setGameAnswers({});
    try {
      const res = await apiFetch<{ questions: GameQuestion[] }>('/api/student/game/questions');
      setGameQuestions(res.questions);
    } catch {
      // handled silently
    }
  }

  useEffect(() => {
    if (section === 'shop') loadShop();
    if (section === 'leaderboard') loadLeaderboard();
    if (section === 'game') loadGame();
  }, [section]);

  async function handleRedeem(gift: GiftItem) {
    setShopError(null);
    setShopMsg(null);
    if (user.chestnuts < gift.costChestnuts) {
      const missing = gift.costChestnuts - user.chestnuts;
      setShopError(
        `Em hiện có ${user.chestnuts} hạt dẻ, còn thiếu ${missing} hạt dẻ nữa để đổi "${gift.name}".`
      );
      return;
    }
    setRedeemingId(gift.id);
    try {
      const res = await apiFetch<{ user: AuthUser; message: string }>('/api/student/gifts/redeem', {
        method: 'POST',
        body: JSON.stringify({ giftId: gift.id }),
      });
      onUserUpdate(res.user);
      setShopMsg(res.message);
      await loadShop();
    } catch (err) {
      setShopError(err instanceof Error ? err.message : 'Đổi quà không thành công.');
    } finally {
      setRedeemingId(null);
    }
  }

  async function handleSubmitGame() {
    const answers = gameQuestions.map((q) => ({
      id: q.id,
      selectedIndex: gameAnswers[q.id] ?? -1,
    }));
    if (answers.some((a) => a.selectedIndex < 0)) {
      return;
    }
    try {
      const res = await apiFetch<{
        score: number;
        total: number;
        rewardPoints: number;
        rewardChestnuts: number;
        details: Array<{ id: string; correct: boolean; correctIndex: number; explanation: string }>;
        user: AuthUser;
      }>('/api/student/game/submit', {
        method: 'POST',
        body: JSON.stringify({ answers, subject: SUBJECT_OPTIONS[0] }),
      });
      setGameResult(res);
      if (res.user) onUserUpdate(res.user);
    } catch {
      // ignore
    }
  }

  async function handleSubmitSurvey(e: React.FormEvent) {
    e.preventDefault();
    setSurveyMsg(null);
    setSurveyError(null);
    try {
      const res = await apiFetch<{ user: AuthUser; message: string }>('/api/student/survey', {
        method: 'POST',
        body: JSON.stringify({
          confidenceScore,
          selfTryHabit,
          helpfulPart,
          feedbackText,
        }),
      });
      onUserUpdate(res.user);
      setSurveyMsg(res.message);
      setFeedbackText('');
    } catch (err) {
      setSurveyError(err instanceof Error ? err.message : 'Không gửi được khảo sát.');
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Sub-navigation tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
        {[
          { id: 'shop', label: 'Đổi quà Hạt dẻ', icon: Gift },
          { id: 'leaderboard', label: 'Bảng xếp hạng', icon: Trophy },
          { id: 'game', label: 'Game Tư duy', icon: Gamepad2 },
          { id: 'survey', label: 'Khảo sát', icon: ClipboardCheck },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id as ExploreSection)}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* GIFT SHOP */}
      {section === 'shop' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-slate-900">Cửa hàng đổi quà bằng hạt dẻ</h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Tích hạt dẻ qua mỗi lần tự thử trả lời trước khi xem lời giải.
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Số dư hiện tại</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-700">
                {user.chestnuts} hạt dẻ
              </p>
            </div>
          </div>

          {shopError && (
            <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {shopError}
            </div>
          )}
          {shopMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 font-medium">
              {shopMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {gifts.map((g) => {
              const enough = user.chestnuts >= g.costChestnuts;
              return (
                <div key={g.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">{g.category}</p>
                    <h2 className="text-base font-semibold text-slate-900 mt-0.5">{g.name}</h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{g.description}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold font-mono tabular-nums text-amber-700">
                      {g.costChestnuts} hạt dẻ
                    </span>
                    <button
                      type="button"
                      disabled={redeemingId === g.id}
                      onClick={() => handleRedeem(g)}
                      className={`min-h-[40px] px-4 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                        enough
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                      }`}
                    >
                      {redeemingId === g.id
                        ? 'Đang đổi...'
                        : enough
                          ? 'Đổi quà'
                          : `Thiếu ${g.costChestnuts - user.chestnuts}`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Lịch sử đổi quà</h3>
              {redemptions.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có dữ liệu đổi quà.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {redemptions.map((r) => (
                    <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">{r.giftName}</p>
                        <p className="text-slate-500 tabular-nums">
                          {new Date(r.createdAt).toLocaleDateString('vi-VN')} ·{' '}
                          {r.status === 'approved' ? 'Đã trao' : 'Chờ xác nhận'}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-amber-700 shrink-0">
                        -{r.costChestnuts} hạt dẻ
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Biến động điểm &amp; hạt dẻ gần đây</h3>
              {transactions.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có dữ liệu giao dịch.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {transactions.slice(0, 8).map((tx) => (
                    <div key={tx.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 truncate">{tx.reason}</span>
                      <span className="font-mono tabular-nums text-emerald-700 shrink-0">
                        {tx.deltaPoints > 0 ? `+${tx.deltaPoints}đ ` : ''}
                        {tx.deltaChestnuts !== 0
                          ? `${tx.deltaChestnuts > 0 ? '+' : ''}${tx.deltaChestnuts} hạt dẻ`
                          : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* LEADERBOARD */}
      {section === 'leaderboard' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Bảng xếp hạng học tập lành mạnh</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Xếp hạng dựa trên điểm tích lũy và số lần tự suy nghĩ thực tế của học sinh.
            </p>
          </div>

          {leaderboard.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có dữ liệu xếp hạng.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {leaderboard.map((entry) => (
                <div
                  key={entry.userId}
                  className={`py-3 px-2 rounded-lg flex items-center justify-between gap-3 ${
                    entry.isCurrentUser ? 'bg-emerald-50/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-7 text-sm font-bold font-mono tabular-nums text-slate-700 shrink-0">
                      #{entry.rank}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {entry.displayName} {entry.isCurrentUser ? '(Em)' : ''}
                      </p>
                      <p className="text-xs text-slate-500 truncate tabular-nums">
                        {entry.className} · {entry.rankLabel} · {entry.selfAttemptCount} lần tự thử
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono tabular-nums text-emerald-700">
                      {entry.points} điểm
                    </p>
                    <p className="text-xs font-mono tabular-nums text-amber-700">
                      {entry.chestnuts} hạt dẻ
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MINI-GAME */}
      {section === 'game' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-slate-900">Thử thách Tư duy nhanh</h1>
              <p className="text-xs text-slate-600">
                Trả lời câu hỏi phương pháp giải để rèn thói quen kiểm tra bước đầu và nhận điểm.
              </p>
            </div>
            {gameResult && (
              <button
                type="button"
                onClick={loadGame}
                className="min-h-[40px] px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Chơi lượt mới
              </button>
            )}
          </div>

          {gameResult && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950">
              <p className="font-bold">
                Kết quả: {gameResult.score}/{gameResult.total} câu đúng (+{gameResult.rewardPoints} điểm, +
                {gameResult.rewardChestnuts} hạt dẻ)
              </p>
            </div>
          )}

          <div className="space-y-4">
            {gameQuestions.map((q, idx) => {
              const detail = gameResult?.details.find((d) => d.id === q.id);
              return (
                <div key={q.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5">
                  <p className="text-xs font-medium text-emerald-700">
                    Câu {idx + 1} · {q.subject}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 leading-relaxed">{q.prompt}</p>
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const picked = gameAnswers[q.id] === optIdx;
                      const isCorrectOpt = detail && detail.correctIndex === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={Boolean(gameResult)}
                          onClick={() => setGameAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm transition-colors cursor-pointer ${
                            detail
                              ? isCorrectOpt
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-medium'
                                : picked
                                  ? 'bg-red-50 border-red-300 text-red-900'
                                  : 'bg-white border-slate-200 text-slate-600'
                              : picked
                                ? 'bg-emerald-50 border-emerald-600 text-emerald-950 font-medium'
                                : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {detail && (
                    <p className="text-xs text-slate-600 pt-1">{detail.explanation}</p>
                  )}
                </div>
              );
            })}
          </div>

          {!gameResult && gameQuestions.length > 0 && (
            <button
              type="button"
              disabled={Object.keys(gameAnswers).length < gameQuestions.length}
              onClick={handleSubmitGame}
              className="w-full min-h-[46px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Nộp bài thử thách ({Object.keys(gameAnswers).length}/{gameQuestions.length})
            </button>
          )}
        </div>
      )}

      {/* SURVEY */}
      {section === 'survey' && (
        <form onSubmit={handleSubmitSurvey} className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Khảo sát thói quen học với AI</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Chia sẻ nhanh cảm nhận của em để thầy cô hỗ trợ phù hợp hơn (+5 điểm, +1 hạt dẻ).
            </p>
          </div>

          {surveyError && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {surveyError}
            </div>
          )}
          {surveyMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 font-medium">
              {surveyMsg}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-2">
              1. Mức độ tự tin khi tự giải bài sau khi nhận gợi ý (1 = Chưa tự tin, 5 = Rất tự tin)
            </label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((score) => (
                <button
                  key={score}
                  type="button"
                  onClick={() => setConfidenceScore(score)}
                  className={`flex-1 min-h-[44px] rounded-lg border text-sm font-bold font-mono cursor-pointer ${
                    confidenceScore === score
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {score}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              2. Thói quen của em khi gặp bài khó?
            </label>
            <select
              value={selfTryHabit}
              onChange={(e) => setSelfTryHabit(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option>Luôn thử nháp trước khi hỏi AI</option>
              <option>Thử suy nghĩ một chút rồi xin gợi ý bước 1</option>
              <option>Thường muốn xem lời giải nhanh để đối chiếu</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              3. Phần nào giúp em hiểu bài nhất?
            </label>
            <select
              value={helpfulPart}
              onChange={(e) => setHelpfulPart(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option>Gợi ý từng bước nhỏ</option>
              <option>Câu hỏi kiểm tra ngắn trước khi mở lời giải</option>
              <option>Sổ tay ôn tập và Nhật ký tư duy</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              4. Góp ý thêm cho thầy cô (tùy chọn)
            </label>
            <textarea
              rows={3}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder="Ví dụ: Em cần thêm bài luyện tập phần phương trình..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Gửi khảo sát
          </button>
        </form>
      )}
    </div>
  );
}
