import React, { useState } from 'react';
import {
  BookMarked,
  Compass,
  GraduationCap,
  LogOut,
  MessageSquare,
  NotebookPen,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './lib/api';
import LandingAuthView from './components/LandingAuthView';
import StudentChatWorkspace from './components/StudentChatWorkspace';
import StudyNotebookView from './components/StudyNotebookView';
import ThinkingJournalView from './components/ThinkingJournalView';
import ExploreHubView from './components/ExploreHubView';
import TeacherDashboardView from './components/TeacherDashboardView';
import type { AuthUser } from '../shared/types';

type StudentTab = 'chat' | 'tutor' | 'notebook' | 'journal' | 'explore';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [studentTab, setStudentTab] = useState<StudentTab>('chat');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [resumeConvId, setResumeConvId] = useState<string | null>(null);

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // clear local session regardless
    } finally {
      setAuthToken(null);
      setUser(null);
      setStudentTab('chat');
      setResumeConvId(null);
      setDrawerOpen(false);
    }
  }

  if (!user) {
    return <LandingAuthView onAuthenticated={(authedUser) => setUser(authedUser)} />;
  }

  // Strict role separation: Teacher goes straight to Teacher Dashboard
  if (user.role === 'teacher') {
    return <TeacherDashboardView user={user} onLogout={handleLogout} />;
  }

  // Student Workspace Shell (Mobile-first 100dvh, compact header + bottom nav < 15% height)
  const navItems: Array<{ id: StudentTab; label: string; icon: React.ElementType }> = [
    { id: 'chat', label: 'Chat AI', icon: MessageSquare },
    { id: 'tutor', label: 'AI Tutor', icon: GraduationCap },
    { id: 'notebook', label: 'Sổ tay', icon: BookMarked },
    { id: 'journal', label: 'Nhật ký', icon: NotebookPen },
    { id: 'explore', label: 'Khám phá', icon: Compass },
  ];

  const isChatOrTutor = studentTab === 'chat' || studentTab === 'tutor';

  return (
    <div className="h-[100dvh] flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 h-13 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-6 min-w-0">
          <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ThinkBridge
          </span>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = studentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStudentTab(item.id);
                    if (item.id !== 'chat') setResumeConvId(null);
                  }}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span className="text-xs font-mono tabular-nums text-slate-700 hidden sm:inline">
            {user.displayName} · {user.points} điểm · {user.chestnuts} hạt dẻ
          </span>
          <span className="text-xs font-mono tabular-nums text-amber-700 font-semibold sm:hidden">
            {user.chestnuts} hạt dẻ
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className={`flex-1 min-h-0 ${isChatOrTutor ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {isChatOrTutor && (
          <StudentChatWorkspace
            mode={studentTab === 'tutor' ? 'tutor' : 'chat'}
            user={user}
            onUserUpdate={setUser}
            drawerOpen={drawerOpen}
            onOpenDrawer={() => setDrawerOpen(true)}
            onCloseDrawer={() => setDrawerOpen(false)}
            initialConversationId={resumeConvId}
          />
        )}

        {studentTab === 'notebook' && (
          <StudyNotebookView
            onOpenConversation={(convId) => {
              setResumeConvId(convId);
              setStudentTab('chat');
            }}
          />
        )}

        {studentTab === 'journal' && <ThinkingJournalView />}

        {studentTab === 'explore' && <ExploreHubView user={user} onUserUpdate={setUser} />}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Điều hướng chính học sinh"
        className="md:hidden shrink-0 h-14 bg-white border-t border-slate-200 grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = studentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setStudentTab(item.id);
                if (item.id !== 'chat') setResumeConvId(null);
              }}
              className={`h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
