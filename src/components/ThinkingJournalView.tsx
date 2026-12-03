import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Circle, Plus } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { ThinkingJournalData } from '../../shared/types';

export default function ThinkingJournalView() {
  const [data, setData] = useState<ThinkingJournalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [goalText, setGoalText] = useState('');
  const [reflectionText, setReflectionText] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  async function loadJournal() {
    setLoading(true);
    try {
      const res = await apiFetch<ThinkingJournalData>('/api/student/journal');
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được nhật ký tư duy.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadJournal();
  }, []);

  async function handleAddGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalText.trim()) return;
    setSavingGoal(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<ThinkingJournalData>('/api/student/journal/goals', {
        method: 'POST',
        body: JSON.stringify({
          goalText: goalText.trim(),
          reflectionText: reflectionText.trim(),
        }),
      });
      setData(res);
      setGoalText('');
      setReflectionText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được mục tiêu.');
    } finally {
      setSavingGoal(false);
    }
  }

  async function toggleGoal(goalId: string, completed: boolean) {
    try {
      const res = await apiFetch<ThinkingJournalData>(`/api/student/journal/goals/${goalId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !completed }),
      });
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không cập nhật được mục tiêu.');
    }
  }

  if (loading) {
    return <div className="max-w-4xl mx-auto p-6 text-sm text-slate-500">Đang tải nhật ký tư duy...</div>;
  }

  if (!data) {
    return (
      <div className="max-w-4xl mx-auto p-6 text-sm text-red-700">
        {errorMsg || 'Chưa có dữ liệu nhật ký tư duy.'}
      </div>
    );
  }

  const hasWeeklyActivity = data.weeklyQuestions > 0 || data.weeklySelfAttempts > 0 || data.weeklyHints > 0;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Nhật ký tư duy</h1>
        <p className="text-sm text-slate-600 tabular-nums">
          Tổng kết thói quen tự thử trước khi hỏi trong tuần ({data.weekStart} → {data.weekEnd})
        </p>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Weekly Metrics from Real Chat Behavior */}
      {!hasWeeklyActivity ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-sm font-semibold text-slate-900">Chưa có dữ liệu tuần này</p>
          <p className="mt-1 text-xs text-slate-600">
            Khi em hỏi bài và tự thử trả lời trong Chat AI, thống kê tuần sẽ tự động cập nhật tại đây.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Tỷ lệ tự thử trước</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
              {data.triedBeforeAskingRate !== null ? `${data.triedBeforeAskingRate}%` : 'Chưa có dữ liệu'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Lần tự thử tuần này</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {data.weeklySelfAttempts}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Xin gợi ý / Lời giải</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {data.weeklyHints} / {data.weeklySolutionsGranted}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Ngày học trong tuần</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
              {data.activeDaysThisWeek}/7
            </p>
          </div>
        </div>
      )}

      {/* Weekly Small Goals */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">Mục tiêu rèn tư duy của em</h2>

        <form onSubmit={handleAddGoal} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={goalText}
              onChange={(e) => setGoalText(e.target.value)}
              placeholder="Ví dụ: Tự viết hướng giải 3 bài Toán trước khi bấm Gợi ý"
              className="flex-1 min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
              required
            />
            <button
              type="submit"
              disabled={savingGoal}
              className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{savingGoal ? 'Đang thêm...' : 'Thêm mục tiêu'}</span>
            </button>
          </div>
          <input
            type="text"
            value={reflectionText}
            onChange={(e) => setReflectionText(e.target.value)}
            placeholder="Ghi chú ngắn (tùy chọn): Điều em rút ra được tuần này..."
            className="w-full min-h-[40px] px-3 py-2 border border-slate-200 rounded-lg text-xs"
          />
        </form>

        {data.goals.length === 0 ? (
          <p className="text-xs text-slate-500">Chưa có mục tiêu nào. Hãy đặt một mục tiêu nhỏ cho tuần này.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.goals.map((g) => (
              <div key={g.id} className="py-3 flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => toggleGoal(g.id, g.completed)}
                  className="min-h-[40px] min-w-[40px] -ml-2 flex items-center justify-center text-emerald-700 shrink-0 cursor-pointer"
                  aria-label={g.completed ? 'Đánh dấu chưa xong' : 'Đánh dấu hoàn thành'}
                >
                  {g.completed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400" />
                  )}
                </button>
                <div className="min-w-0 flex-1 pt-1.5">
                  <p className={`text-sm font-medium break-words ${g.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                    {g.goalText}
                  </p>
                  {g.reflectionText && (
                    <p className="mt-0.5 text-xs text-slate-500 break-words">{g.reflectionText}</p>
                  )}
                  <p className="mt-0.5 text-xs text-slate-400 tabular-nums">Tuần {g.weekKey}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Earned Badges */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Huy hiệu tự học</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.badges.map((b) => (
            <div
              key={b.id}
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                b.earned
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  b.earned ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-400'
                }`}
              >
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900">{b.title}</p>
                <p className="text-xs text-slate-600 mt-0.5">{b.description}</p>
                <p className={`text-xs font-medium mt-1.5 tabular-nums ${b.earned ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {b.earned ? 'Đã đạt được' : b.progressText}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
