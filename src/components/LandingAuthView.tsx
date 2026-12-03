import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Eye, EyeOff, GraduationCap, ShieldCheck, Sparkles, UserCheck } from 'lucide-react';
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

  async function handleDemoLogin(role: 'student' | 'teacher') {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng nhập demo thất bại.');
      setSubmitting(false);
    }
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
    <div className="min-h-[100dvh] flex flex-col bg-slate-50 text-slate-950 font-sans">
      {/* Top Bar with School Blue theme & Chestnut orange accent */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-sky-100 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-600 to-blue-700 text-white font-bold flex items-center justify-center text-lg shadow-sm">
              TB
            </div>
            <div>
              <a href="#top" className="text-lg font-bold tracking-tight text-sky-900 block leading-snug">
                ThinkBridge
              </a>
              <p className="text-[11px] font-medium text-amber-700 leading-none">
                Hỏi AI thông minh – Tự nghĩ trước khi xem đáp án
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#phuong-phap" className="hover:text-sky-700 transition-colors">Phương pháp</a>
            <a href="#hoc-sinh" className="hover:text-sky-700 transition-colors">Học sinh</a>
            <a href="#giao-vien" className="hover:text-sky-700 transition-colors">Giáo viên</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleDemoLogin('student')}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Học sinh demo</span>
            </button>
            <button
              type="button"
              onClick={() => handleDemoLogin('teacher')}
              className="hidden sm:inline-flex min-h-[40px] px-3.5 py-2 text-xs font-semibold text-sky-900 bg-sky-100 hover:bg-sky-200 rounded-lg items-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Giáo viên demo</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main id="top" className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 sm:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold w-fit">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Nền tảng AI học tập có trách nhiệm</span>
              </div>
              
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight">
                Hỏi AI thông minh – <span className="text-sky-700">Tự nghĩ trước khi xem đáp án</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                Gia sư AI Socratic hướng dẫn học sinh từng bước nhỏ, khuyến khích tự tư duy và thưởng hạt dẻ vui vẻ. Đồng thời giúp giáo viên nắm bắt mức độ chủ động của lớp trong tích tắc.
              </p>

              {/* Quick Demo & Login Actions */}
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleDemoLogin('student')}
                  className="min-h-[48px] px-6 py-3 bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold rounded-xl shadow-md inline-flex items-center gap-2 transition-transform active:scale-95 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Trải nghiệm Học sinh demo</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDemoLogin('teacher')}
                  className="min-h-[48px] px-6 py-3 bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold rounded-xl shadow-md inline-flex items-center gap-2 transition-transform active:scale-95 cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Mở Dashboard Giáo viên demo</span>
                </button>

                <button
                  type="button"
                  onClick={() => openAuth('student_login')}
                  className="min-h-[48px] px-5 py-3 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Đăng nhập / Đăng ký
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="w-full rounded-2xl overflow-hidden border border-sky-100 shadow-lg bg-white min-h-[260px] sm:min-h-[340px] flex items-center justify-center relative">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_thinkbridge_study_1796137580970.jpg"
                    alt="Không gian học tập ThinkBridge"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-8 text-center bg-sky-50 w-full h-full flex flex-col items-center justify-center">
                    <BookOpen className="w-12 h-12 text-sky-600 mb-3" />
                    <p className="text-sm font-bold text-sky-950">ThinkBridge Learning Studio</p>
                    <p className="text-xs text-sky-700 mt-1">Học sinh tự lập · Giáo viên an tâm</p>
                  </div>
                )}
                {/* Floating Chestnut Badge */}
                <div className="absolute bottom-4 left-4 bg-white/95 backdrop-blur px-3.5 py-2 rounded-xl shadow-md border border-amber-200 flex items-center gap-2">
                  <span className="text-xl">🌰</span>
                  <div>
                    <p className="text-xs font-bold text-slate-900">+3 Hạt dẻ khi tự thử</p>
                    <p className="text-[10px] text-slate-500">Đổi quà văn phòng phẩm hấp dẫn</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three Steps / Pillars */}
        <section id="phuong-phap" className="border-t border-sky-100 bg-white py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
                3 bước học tập có trách nhiệm cùng ThinkBridge
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Thiết kế đặc biệt giúp học sinh hình thành tư duy độc lập thay vì phụ thuộc tuyệt đối vào AI.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div id="hoc-sinh" className="p-6 rounded-2xl bg-sky-50/70 border border-sky-100 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-sky-600 text-white font-bold flex items-center justify-center text-sm shadow-sm">
                  01
                </div>
                <h3 className="text-lg font-bold text-slate-900">Hỏi bài &amp; Nhận gợi ý</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Gửi câu hỏi bằng văn bản hoặc chụp ảnh bài tập. AI phân tích và dẫn dắt từng bước nhỏ, không bao giờ đưa đáp án ngay từ đầu.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-amber-50/70 border border-amber-100 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-amber-600 text-white font-bold flex items-center justify-center text-sm shadow-sm">
                  02
                </div>
                <h3 className="text-lg font-bold text-slate-900">Cổng tự thử trước khi mở giải</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Muốn xem lời giải chi tiết? Hệ thống yêu cầu em tự viết hướng làm hoặc trả lời câu hỏi kiểm tra ngắn trước khi mở khóa đáp án.
                </p>
              </div>

              <div id="giao-vien" className="p-6 rounded-2xl bg-blue-50/70 border border-blue-100 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-blue-700 text-white font-bold flex items-center justify-center text-sm shadow-sm">
                  03
                </div>
                <h3 className="text-lg font-bold text-slate-900">Nhận thưởng &amp; Giáo viên đồng hành</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Học có trách nhiệm được cộng điểm, hạt dẻ đổi quà. Giáo viên theo dõi sát mức độ chủ động của từng em qua Dashboard trực quan.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-sky-100 bg-sky-50/50 py-6 px-4 text-center text-xs text-sky-900">
        ThinkBridge · Nền tảng AI Chat học tập &amp; Theo dõi tư duy · Hoạt động mượt mà trên mọi thiết bị
      </footer>

      {/* Auth Modal */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-sky-100 shadow-2xl p-6 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 id="auth-modal-title" className="text-lg font-bold text-slate-900">
                  {activeTab === 'student_register'
                    ? 'Đăng ký tài khoản học sinh'
                    : activeTab === 'teacher_login'
                      ? 'Đăng nhập Cổng Giáo viên'
                      : 'Đăng nhập Học sinh'}
                </h2>
                <p className="text-xs text-amber-700 mt-0.5">Hỏi AI thông minh – Tự nghĩ trước khi xem đáp án</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Đóng"
              >
                ✕
              </button>
            </div>

            {/* Quick Demo inside Modal */}
            <div className="mb-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleDemoLogin('student')}
                className="min-h-[42px] px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Học sinh demo nhanh</span>
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin('teacher')}
                className="min-h-[42px] px-3 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Giáo viên demo nhanh</span>
              </button>
            </div>

            {/* Segmented Tab Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-sky-50 rounded-lg mb-5 border border-sky-100">
              <button
                type="button"
                onClick={() => openAuth('student_login')}
                className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'student_login'
                    ? 'bg-white text-sky-900 shadow-xs'
                    : 'text-slate-600 hover:text-sky-900'
                }`}
              >
                Học sinh
              </button>
              <button
                type="button"
                onClick={() => openAuth('student_register')}
                className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'student_register'
                    ? 'bg-white text-sky-900 shadow-xs'
                    : 'text-slate-600 hover:text-sky-900'
                }`}
              >
                Đăng ký mới
              </button>
              <button
                type="button"
                onClick={() => openAuth('teacher_login')}
                className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  activeTab === 'teacher_login'
                    ? 'bg-white text-sky-900 shadow-xs'
                    : 'text-slate-600 hover:text-sky-900'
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
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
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
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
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
                    placeholder="Ví dụ: Thầy Nguyễn Văn Đức"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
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
                      activeTab === 'teacher_login' ? 'admin' : 'Ví dụ: minhanh'
                    }
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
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
                    className="w-full min-h-[44px] px-3 py-2 pr-11 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-600"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-800 cursor-pointer"
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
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
