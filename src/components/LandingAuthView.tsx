import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Eye, EyeOff, GraduationCap, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { AuthUser } from '../../shared/types';

interface LandingAuthViewProps {
  onAuthenticated: (user: AuthUser) => void;
}

type AuthTab = 'student_login' | 'student_register' | 'teacher_login';

export default function LandingAuthView({ onAuthenticated }: LandingAuthViewProps) {
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [activeTab, setActiveTab] = useState<AuthTab>('student_login');
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);
  const [checkingAdmin, setCheckingAdmin] = useState<boolean>(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [className, setClassName] = useState('Lớp 9A');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setCheckingAdmin(true);
    apiFetch<{ adminConfigured: boolean }>('/api/auth/admin-status')
      .then((res) => {
        if (active) setAdminConfigured(res.adminConfigured);
      })
      .catch(() => {
        // default to login form
      })
      .finally(() => {
        if (active) setCheckingAdmin(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openAuth(tab: AuthTab) {
    setActiveTab(tab);
    setErrorMsg(null);
    setPassword('');
    if (tab === 'teacher_login') {
      setUsername('admin');
    } else if (username === 'admin') {
      setUsername('');
    }
    setShowAuthModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (activeTab === 'student_register') {
      if (!displayName.trim() || !username.trim() || !password) {
        setErrorMsg('Vui lòng điền đầy đủ họ tên, tên đăng nhập và mật khẩu.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            displayName: displayName.trim(),
            username: username.trim().toLowerCase(),
            className: className.trim() || 'Lớp 9A',
            password,
          }),
        });
        setAuthToken(res.token);
        onAuthenticated(res.user);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Đăng ký không thành công.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (activeTab === 'teacher_login' && !adminConfigured) {
      if (password.length < 6) {
        setErrorMsg('Mật khẩu giáo viên cần ít nhất 6 ký tự.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/claim-admin', {
          method: 'POST',
          body: JSON.stringify({
            displayName: displayName.trim() || 'Giáo viên Quản lý',
            password,
          }),
        });
        setAuthToken(res.token);
        setAdminConfigured(true);
        onAuthenticated(res.user);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Không thể khởi tạo tài khoản giáo viên.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const effectiveUser = activeTab === 'teacher_login' ? (username.trim() || 'admin') : username.trim();
    if (!effectiveUser || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: effectiveUser.toLowerCase(),
          password,
          portal: activeTab === 'teacher_login' ? 'teacher' : 'student',
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-slate-50 text-slate-900">
      {/* Three-zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <a href="#top" className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ThinkBridge
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#phuong-phap" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Phương pháp
            </a>
            <a href="#hoc-sinh" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Học sinh
            </a>
            <a href="#giao-vien" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Giáo viên
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openAuth('student_login')}
              className="min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Bắt đầu học
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main id="top" className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-12 sm:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-emerald-700 mb-3">
                Học tập chủ động · Hướng dẫn từng bước
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-tight max-w-xl">
                AI dẫn dắt em tự nghĩ ra lời giải, không làm hộ bài tập.
              </h1>
              <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Chụp ảnh hoặc gõ đề bài để nhận gợi ý từng bước. Tích lũy điểm và hạt dẻ mỗi khi tự thử giải trước khi mở đáp án, đồng thời giúp giáo viên theo dõi sát tiến bộ của cả lớp.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => openAuth('student_login')}
                  className="min-h-[44px] px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Đăng nhập học sinh</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('student_register')}
                  className="min-h-[44px] px-5 py-2.5 bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Đăng ký tài khoản
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('teacher_login')}
                  className="min-h-[44px] px-4 py-2.5 text-slate-700 hover:text-slate-900 hover:bg-slate-100 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cổng Giáo viên
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-white min-h-[240px] sm:min-h-[320px] flex items-center justify-center">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_thinkbridge_study_1796137580970.jpg"
                    alt="Bàn học gọn gàng với vở toán và dụng cụ học tập bên cửa sổ sáng"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-8 text-center">
                    <BookOpen className="w-10 h-10 text-emerald-700 mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-700">
                      Không gian học tập ThinkBridge
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Three Clear Pillars */}
        <section id="phuong-phap" className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div id="hoc-sinh">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
                <BookOpen className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Hỏi bài bằng chữ hoặc ảnh</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                AI phân tích đề bài và chia thành các bước nhỏ. Nút Xem lời giải chỉ mở sau khi học sinh tự viết hướng làm hoặc trả lời câu hỏi kiểm tra ngắn.
              </p>
            </div>

            <div>
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center mb-3">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Tích điểm, hạt dẻ &amp; Sổ tay</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Mỗi lần tự suy nghĩ trước được thưởng điểm và hạt dẻ thật để đổi quà, theo dõi mục tiêu tuần trong Nhật ký tư duy và lưu bài khó vào Sổ tay ôn tập.
              </p>
            </div>

            <div id="giao-vien">
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center mb-3">
                <GraduationCap className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Dashboard thật cho giáo viên</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Lọc theo khoảng ngày và môn học để biết bạn nào học chủ động, bạn nào đang dựa vào AI quá nhiều, ghi chú kế hoạch hỗ trợ và xuất báo cáo CSV.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-5 px-4 text-center text-xs text-slate-500">
        ThinkBridge · Nền tảng hỗ trợ tự học có trách nhiệm dành cho học sinh và giáo viên
      </footer>

      {/* Auth Modal */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl p-5 sm:p-6 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 id="auth-modal-title" className="text-lg font-bold text-slate-900">
                {activeTab === 'student_register'
                  ? 'Đăng ký học sinh'
                  : activeTab === 'teacher_login'
                    ? 'Đăng nhập Giáo viên'
                    : 'Đăng nhập Học sinh'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>

            {/* Segmented Tab Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-5">
              <button
                type="button"
                onClick={() => openAuth('student_login')}
                className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'student_login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Học sinh
              </button>
              <button
                type="button"
                onClick={() => openAuth('student_register')}
                className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'student_register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng ký mới
              </button>
              <button
                type="button"
                onClick={() => openAuth('teacher_login')}
                className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'teacher_login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Giáo viên
              </button>
            </div>

            {activeTab === 'teacher_login' && !adminConfigured && !checkingAdmin && (
              <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>
                  Lần đầu truy cập: hãy đặt mật khẩu cho tài khoản <strong>admin</strong> để mở Dashboard Giáo viên.
                </span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {activeTab === 'student_register' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Họ và tên học sinh
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ví dụ: Nguyễn Minh Anh"
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Lớp học
                    </label>
                    <input
                      type="text"
                      value={className}
                      onChange={(e) => setClassName(e.target.value)}
                      placeholder="Ví dụ: Lớp 9A"
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </>
              )}

              {activeTab === 'teacher_login' && !adminConfigured ? (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Tên hiển thị Giáo viên
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ví dụ: Cô Lan — GV Toán"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Tên đăng nhập
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={
                      activeTab === 'teacher_login' ? 'admin' : 'Ví dụ: minhanh9a'
                    }
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {activeTab === 'teacher_login' && !adminConfigured
                    ? 'Đặt mật khẩu cho tài khoản admin (từ 6 ký tự)'
                    : 'Mật khẩu'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu"
                    className="w-full min-h-[44px] px-3 py-2 pr-11 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Đang xử lý...'
                  : activeTab === 'student_register'
                    ? 'Tạo tài khoản và vào học'
                    : activeTab === 'teacher_login' && !adminConfigured
                      ? 'Khởi tạo Admin và vào Dashboard'
                      : 'Đăng nhập'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
