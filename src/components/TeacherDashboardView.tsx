import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  LogOut,
  Search,
  X,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../lib/api';
import {
  SUBJECT_OPTIONS,
  type AuthUser,
  type RiskLevel,
  type TeacherDashboardData,
  type TeacherStudentDetail,
  type TeacherStudentMetric,
} from '../../shared/types';

interface TeacherDashboardViewProps {
  user: AuthUser;
  onLogout: () => void;
}

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function RiskLabel({ risk }: { risk: RiskLevel }) {
  if (risk === 'Cao') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Cao</span>
      </span>
    );
  }
  if (risk === 'Cần theo dõi') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
        <Eye className="w-3.5 h-3.5 shrink-0" />
        <span>Cần theo dõi</span>
      </span>
    );
  }
  if (risk === 'Thấp') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Thấp</span>
      </span>
    );
  }
  return <span className="text-xs text-slate-500">Chưa có dữ liệu</span>;
}

export default function TeacherDashboardView({ user, onLogout }: TeacherDashboardViewProps) {
  const todayStr = toIsoDate(new Date());
  const defaultFromStr = toIsoDate(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000));

  const [fromDate, setFromDate] = useState(defaultFromStr);
  const [toDate, setToDate] = useState(todayStr);
  const [subject, setSubject] = useState('Tất cả');
  const [riskFilter, setRiskFilter] = useState('Tất cả');
  const [searchQuery, setSearchQuery] = useState('');

  const [dashboard, setDashboard] = useState<TeacherDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Student Detail Drawer
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [studentDetail, setStudentDetail] = useState<TeacherStudentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteFocus, setNoteFocus] = useState<'Thấp' | 'Cần theo dõi' | 'Cao'>('Cần theo dõi');
  const [savingNote, setSavingNote] = useState(false);

  function buildQueryString() {
    const params = new URLSearchParams({
      from: fromDate,
      to: toDate,
      subject,
      risk: riskFilter,
    });
    return params.toString();
  }

  async function fetchDashboard() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<TeacherDashboardData>(
        `/api/teacher/dashboard?${buildQueryString()}`
      );
      setDashboard(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được dữ liệu dashboard.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchStudentDetail(studentId: string) {
    setLoadingDetail(true);
    try {
      const params = new URLSearchParams({
        from: fromDate,
        to: toDate,
        subject,
      });
      const detail = await apiFetch<TeacherStudentDetail>(
        `/api/teacher/students/${studentId}?${params.toString()}`
      );
      setStudentDetail(detail);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được chi tiết học sinh.');
    } finally {
      setLoadingDetail(false);
    }
  }

  useEffect(() => {
    fetchDashboard();
    if (selectedStudentId) {
      fetchStudentDetail(selectedStudentId);
    }
  }, [fromDate, toDate, subject, riskFilter]);

  function openStudent(s: TeacherStudentMetric) {
    setSelectedStudentId(s.studentId);
    setNoteFocus(s.riskLevel === 'Cao' || s.riskLevel === 'Cần theo dõi' ? s.riskLevel : 'Cần theo dõi');
    fetchStudentDetail(s.studentId);
  }

  function applyPreset(days: number) {
    const end = new Date();
    const start = new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
    setFromDate(toIsoDate(start));
    setToDate(toIsoDate(end));
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudentId || !noteText.trim()) return;
    setSavingNote(true);
    try {
      const updated = await apiFetch<TeacherStudentDetail>(
        `/api/teacher/students/${selectedStudentId}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({
            planNote: noteText.trim(),
            focusLevel: noteFocus,
            from: fromDate,
            to: toDate,
            subject,
          }),
        }
      );
      setStudentDetail(updated);
      setNoteText('');
      fetchDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được ghi chú.');
    } finally {
      setSavingNote(false);
    }
  }

  async function handleExportCsv() {
    setExporting(true);
    setErrorMsg(null);
    try {
      const token = getAuthToken();
      const response = await fetch(`/api/teacher/export?${buildQueryString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        throw new Error('Không xuất được tệp CSV.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `thinkbridge-lop-${fromDate}-den-${toDate}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Xuất dữ liệu thất bại.');
    } finally {
      setExporting(false);
    }
  }

  const displayedStudents = (dashboard?.students ?? []).filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      s.displayName.toLowerCase().includes(q) ||
      s.username.toLowerCase().includes(q) ||
      s.className.toLowerCase().includes(q)
    );
  });

  const maxDailyTotal = Math.max(
    1,
    ...(dashboard?.dailyTrend ?? []).map((d) => d.selfAttempts + d.hints + d.solutions)
  );

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              ThinkBridge
            </span>
            <span className="text-xs text-slate-500 hidden sm:inline truncate">
              Dashboard Giáo viên · {user.displayName}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-6">
        {/* Title & Filter Bar */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Tổng quan mức độ chủ động của lớp</h1>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                Dữ liệu thật từ {fromDate} đến {toDate} · Cập nhật theo bộ lọc đang chọn
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => applyPreset(1)}
                  className="min-h-[34px] px-2.5 text-xs font-medium rounded-md hover:bg-white cursor-pointer"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(7)}
                  className="min-h-[34px] px-2.5 text-xs font-medium rounded-md hover:bg-white cursor-pointer"
                >
                  7 ngày
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset(30)}
                  className="min-h-[34px] px-2.5 text-xs font-medium rounded-md hover:bg-white cursor-pointer"
                >
                  30 ngày
                </button>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exporting || !dashboard}
                className="min-h-[40px] px-3.5 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{exporting ? 'Đang xuất...' : 'Xuất CSV'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Từ ngày</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Đến ngày</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Môn học</label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="Tất cả">Tất cả môn</option>
                {SUBJECT_OPTIONS.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Mức cần quan tâm</label>
              <select
                value={riskFilter}
                onChange={(e) => setRiskFilter(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="Tất cả">Tất cả mức</option>
                <option value="Cao">Rủi ro Cao</option>
                <option value="Cần theo dõi">Cần theo dõi</option>
                <option value="Thấp">Rủi ro Thấp</option>
                <option value="Chưa có dữ liệu">Chưa có dữ liệu</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Tìm học sinh</label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tên hoặc lớp..."
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                />
              </div>
            </div>
          </div>
        </section>

        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        {loading || !dashboard ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Đang tổng hợp dữ liệu thật của lớp...
          </div>
        ) : (
          <>
            {/* Overview KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Học sinh có hoạt động / Tổng</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {dashboard.overview.totalStudents > 0
                    ? `${dashboard.overview.activeStudents}/${dashboard.overview.totalStudents}`
                    : 'Chưa có dữ liệu'}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {dashboard.overview.totalQuestions} câu hỏi trong kỳ lọc
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Tỷ lệ tự thử / Làm đúng TB</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {dashboard.overview.avgSelfAttemptRate !== null
                    ? `${dashboard.overview.avgSelfAttemptRate}%`
                    : 'Chưa có dữ liệu'}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  Đúng hướng:{' '}
                  {dashboard.overview.avgCorrectRate !== null
                    ? `${dashboard.overview.avgCorrectRate}%`
                    : 'Chưa có dữ liệu'}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Xin gợi ý / Mở lời giải</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {dashboard.overview.totalHints} / {dashboard.overview.totalSolutionsGranted}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  Xin đáp án sớm bị chặn: {dashboard.overview.totalEarlySolutionBlocks}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Học sinh cần quan tâm</p>
                <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-red-700">
                  {dashboard.overview.highRiskCount + dashboard.overview.watchRiskCount}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  Cao: {dashboard.overview.highRiskCount} · Theo dõi: {dashboard.overview.watchRiskCount}
                </p>
              </div>
            </section>

            {/* Daily Trend + Priority Attention */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">Biểu đồ hành vi học theo ngày</h2>
                  <div className="flex items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" /> Tự thử
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" /> Xin gợi ý
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-red-500 inline-block" /> Xin lời giải
                    </span>
                  </div>
                </div>

                {dashboard.dailyTrend.length === 0 ? (
                  <div className="h-44 flex items-center justify-center border border-dashed border-slate-200 rounded-lg text-sm text-slate-500">
                    Chưa có dữ liệu trong khoảng thời gian đã lọc
                  </div>
                ) : (
                  <div className="h-48 flex items-end gap-2 overflow-x-auto pt-4 pb-2">
                    {dashboard.dailyTrend.map((d) => {
                      const selfH = Math.round((d.selfAttempts / maxDailyTotal) * 120);
                      const hintH = Math.round((d.hints / maxDailyTotal) * 120);
                      const solH = Math.round((d.solutions / maxDailyTotal) * 120);
                      return (
                        <div key={d.date} className="flex flex-col items-center min-w-[44px] flex-1">
                          <div className="w-full max-w-[32px] flex flex-col justify-end h-32 gap-0.5">
                            {d.solutions > 0 && (
                              <div
                                style={{ height: `${Math.max(4, solH)}px` }}
                                className="w-full bg-red-500 rounded-t-xs"
                                title={`Xin lời giải: ${d.solutions}`}
                              />
                            )}
                            {d.hints > 0 && (
                              <div
                                style={{ height: `${Math.max(4, hintH)}px` }}
                                className="w-full bg-amber-500"
                                title={`Xin gợi ý: ${d.hints}`}
                              />
                            )}
                            {d.selfAttempts > 0 && (
                              <div
                                style={{ height: `${Math.max(4, selfH)}px` }}
                                className="w-full bg-emerald-600 rounded-b-xs"
                                title={`Tự thử: ${d.selfAttempts}`}
                              />
                            )}
                          </div>
                          <span className="mt-2 text-[11px] font-mono tabular-nums text-slate-500">
                            {d.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-900">Học sinh ưu tiên cần quan tâm</h2>
                {dashboard.priorityStudents.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-500">
                    Chưa có học sinh nào ở mức Cần theo dõi hoặc Cao trong bộ lọc hiện tại.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {dashboard.priorityStudents.slice(0, 6).map((s) => (
                      <button
                        key={s.studentId}
                        type="button"
                        onClick={() => openStudent(s)}
                        className="w-full text-left py-2.5 px-2 hover:bg-slate-50 rounded-lg flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{s.displayName}</p>
                          <p className="text-xs text-slate-500 truncate tabular-nums">
                            {s.className} · Tự thử:{' '}
                            {s.selfAttemptRate !== null ? `${s.selfAttemptRate}%` : 'Chưa có dữ liệu'} ·
                            Xin sớm: {s.earlySolutionAttemptsCount}
                          </p>
                        </div>
                        <RiskLabel risk={s.riskLevel} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Full Student List */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Danh sách học sinh ({displayedStudents.length})
                </h2>
                <span className="text-xs text-slate-500">Bấm vào học sinh để xem chi tiết &amp; ghi chú</span>
              </div>

              {displayedStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Chưa có dữ liệu học sinh phù hợp với bộ lọc hiện tại.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">Học sinh</th>
                          <th className="py-3 px-3">Rủi ro AI</th>
                          <th className="py-3 px-3 text-right">Câu hỏi</th>
                          <th className="py-3 px-3 text-right">Tự thử</th>
                          <th className="py-3 px-3 text-right">Tỷ lệ tự thử</th>
                          <th className="py-3 px-3 text-right">Làm đúng</th>
                          <th className="py-3 px-3 text-right">Gợi ý</th>
                          <th className="py-3 px-3 text-right">Lời giải / Chặn</th>
                          <th className="py-3 px-4">Ghi chú gần nhất</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {displayedStudents.map((s) => (
                          <tr
                            key={s.studentId}
                            onClick={() => openStudent(s)}
                            className="hover:bg-slate-50 cursor-pointer"
                          >
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900">{s.displayName}</p>
                              <p className="text-xs text-slate-500">
                                {s.className} · @{s.username}
                              </p>
                            </td>
                            <td className="py-3 px-3">
                              <RiskLabel risk={s.riskLevel} />
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {s.questionsCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {s.selfAttemptsCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {s.selfAttemptRate !== null ? `${s.selfAttemptRate}%` : 'Chưa có dữ liệu'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {s.correctRate !== null ? `${s.correctRate}%` : 'Chưa có dữ liệu'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {s.hintsCount}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {s.solutionsGrantedCount} / {s.earlySolutionAttemptsCount}
                            </td>
                            <td className="py-3 px-4 max-w-[220px] truncate text-xs text-slate-600">
                              {s.latestNote || 'Chưa có ghi chú'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {displayedStudents.map((s) => (
                      <button
                        key={s.studentId}
                        type="button"
                        onClick={() => openStudent(s)}
                        className="w-full text-left p-4 hover:bg-slate-50 space-y-1.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 truncate">{s.displayName}</p>
                          <RiskLabel risk={s.riskLevel} />
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {s.className} · Tự thử:{' '}
                          {s.selfAttemptRate !== null ? `${s.selfAttemptRate}%` : 'Chưa có dữ liệu'} ·
                          Đúng: {s.correctRate !== null ? `${s.correctRate}%` : 'Chưa có dữ liệu'}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Hỏi: {s.questionsCount} · Gợi ý: {s.hintsCount} · Mở giải:{' '}
                          {s.solutionsGrantedCount} · Chặn sớm: {s.earlySolutionAttemptsCount}
                        </p>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>

      {/* Student Detail Drawer */}
      {selectedStudentId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setSelectedStudentId(null)}
          />
          <aside className="relative z-10 w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 truncate">
                  {studentDetail?.student.displayName ?? 'Chi tiết học sinh'}
                </h2>
                <p className="text-xs text-slate-500 tabular-nums">
                  Khoảng lọc: {fromDate} → {toDate} · Môn: {subject}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentId(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Đóng chi tiết"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {loadingDetail || !studentDetail ? (
                <p className="text-sm text-slate-500">Đang tải chi tiết hành vi học tập...</p>
              ) : (
                <>
                  {/* Filtered Student Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="p-3 rounded-lg border border-slate-200">
                      <p className="text-xs text-slate-500">Mức rủi ro</p>
                      <div className="mt-1">
                        <RiskLabel risk={studentDetail.student.riskLevel} />
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200">
                      <p className="text-xs text-slate-500">Tỷ lệ tự thử</p>
                      <p className="mt-1 text-base font-bold font-mono tabular-nums">
                        {studentDetail.student.selfAttemptRate !== null
                          ? `${studentDetail.student.selfAttemptRate}%`
                          : 'Chưa có dữ liệu'}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200">
                      <p className="text-xs text-slate-500">Tỷ lệ làm đúng</p>
                      <p className="mt-1 text-base font-bold font-mono tabular-nums">
                        {studentDetail.student.correctRate !== null
                          ? `${studentDetail.student.correctRate}%`
                          : 'Chưa có dữ liệu'}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200">
                      <p className="text-xs text-slate-500">Xin gợi ý</p>
                      <p className="mt-1 text-base font-bold font-mono tabular-nums">
                        {studentDetail.student.hintsCount}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200">
                      <p className="text-xs text-slate-500">Mở lời giải</p>
                      <p className="mt-1 text-base font-bold font-mono tabular-nums">
                        {studentDetail.student.solutionsGrantedCount}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200">
                      <p className="text-xs text-slate-500">Xin giải sớm bị chặn</p>
                      <p className="mt-1 text-base font-bold font-mono tabular-nums text-red-700">
                        {studentDetail.student.earlySolutionAttemptsCount}
                      </p>
                    </div>
                  </div>

                  {/* Support Plan Form */}
                  <form onSubmit={handleSaveNote} className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50">
                    <h3 className="text-sm font-bold text-slate-900">Ghi chú kế hoạch hỗ trợ</h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs font-medium text-slate-600">Mức ưu tiên:</label>
                      {(['Thấp', 'Cần theo dõi', 'Cao'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setNoteFocus(lvl)}
                          className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-md border cursor-pointer ${
                            noteFocus === lvl
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={3}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Ví dụ: Em thường xin đáp án sớm ở phần phương trình. Cần nhắc em viết bước biến đổi đầu tiên trước khi bấm gợi ý."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                      required
                    />
                    <button
                      type="submit"
                      disabled={savingNote}
                      className="min-h-[42px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      {savingNote ? 'Đang lưu...' : 'Lưu ghi chú hỗ trợ'}
                    </button>
                  </form>

                  {/* Teacher Notes History */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-900">Lịch sử ghi chú hỗ trợ</h3>
                    {studentDetail.notes.length === 0 ? (
                      <p className="text-xs text-slate-500">Chưa có ghi chú hỗ trợ nào cho học sinh này.</p>
                    ) : (
                      <div className="space-y-2">
                        {studentDetail.notes.map((n) => (
                          <div key={n.id} className="p-3 rounded-lg border border-slate-200 bg-white space-y-1">
                            <p className="text-xs text-slate-500 tabular-nums">
                              {n.teacherName} · {new Date(n.createdAt).toLocaleString('vi-VN')} · Ưu tiên:{' '}
                              <span className="font-semibold text-slate-800">{n.focusLevel}</span>
                            </p>
                            <p className="text-sm text-slate-800 whitespace-pre-wrap">{n.planNote}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Filtered Conversations */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-900">
                      Phiên hỏi bài trong khoảng ngày đã lọc ({studentDetail.conversations.length})
                    </h3>
                    {studentDetail.conversations.length === 0 ? (
                      <p className="text-xs text-slate-500">Chưa có dữ liệu phiên hỏi bài trong khoảng ngày này.</p>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                        {studentDetail.conversations.map((c) => (
                          <div key={c.id} className="p-3 space-y-1">
                            <p className="text-sm font-semibold text-slate-900">{c.title}</p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {c.subject} · Tự thử: {c.selfAttemptCount} · Gợi ý: {c.hintCount} · Chặn sớm:{' '}
                              {c.earlySolutionAttempts} · {new Date(c.updatedAt).toLocaleDateString('vi-VN')}
                            </p>
                            {c.firstQuestionSnippet && (
                              <p className="text-xs text-slate-600 line-clamp-2">{c.firstQuestionSnippet}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
