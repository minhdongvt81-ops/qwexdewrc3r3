import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { SUBJECT_OPTIONS, type StudyNote, type SubjectOption } from '../../shared/types';

interface StudyNotebookViewProps {
  onOpenConversation: (conversationId: string) => void;
}

const STATUS_LABELS: Record<StudyNote['status'], string> = {
  todo: 'Chưa làm',
  in_progress: 'Đang làm',
  done: 'Đã xong',
};

export default function StudyNotebookView({ onOpenConversation }: StudyNotebookViewProps) {
  const [notes, setNotes] = useState<StudyNote[]>([]);
  const [filter, setFilter] = useState<'all' | StudyNote['status']>('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState<SubjectOption>('Toán');
  const [newContent, setNewContent] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadNotes() {
    setLoading(true);
    try {
      const res = await apiFetch<{ notes: StudyNote[] }>('/api/student/notes');
      setNotes(res.notes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được sổ tay.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotes();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ note: StudyNote }>('/api/student/notes', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          subject: newSubject,
          content: newContent.trim(),
        }),
      });
      setNotes((prev) => [res.note, ...prev]);
      setNewTitle('');
      setNewContent('');
      setShowAdd(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thêm được ghi chú.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, status: StudyNote['status']) {
    try {
      const res = await apiFetch<{ note: StudyNote }>(`/api/student/notes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotes((prev) => prev.map((n) => (n.id === id ? res.note : n)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không cập nhật được trạng thái.');
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/student/notes/${id}`, { method: 'DELETE' });
      setNotes((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không xóa được ghi chú.');
    }
  }

  const visibleNotes = filter === 'all' ? notes : notes.filter((n) => n.status === filter);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sổ tay ôn tập</h1>
          <p className="text-sm text-slate-600">
            Lưu lại những dạng bài còn vướng để luyện lại theo từng trạng thái.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((prev) => !prev)}
          className="min-h-[44px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm mục cần ôn</span>
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Tiêu đề bài / kiến thức</label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ví dụ: Bất đẳng thức Cô-si hoặc Câu bị động"
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Môn học</label>
              <select
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value as SubjectOption)}
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nội dung chỗ còn vướng</label>
            <textarea
              rows={3}
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Ghi lại công thức cần nhớ hoặc bước em thường làm nhầm..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[40px] px-4 py-2 text-sm text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg cursor-pointer"
            >
              {saving ? 'Đang lưu...' : 'Lưu ghi chú'}
            </button>
          </div>
        </form>
      )}

      {/* Segmented Status Filter */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
        {(['all', 'todo', 'in_progress', 'done'] as const).map((key) => {
          const label = key === 'all' ? 'Tất cả' : STATUS_LABELS[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Đang tải sổ tay...</p>
      ) : visibleNotes.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-center">
          <p className="text-sm font-medium text-slate-800">Chưa có dữ liệu</p>
          <p className="mt-1 text-xs text-slate-500">
            Em có thể bấm "Lưu Sổ tay" ngay trong khung Chat AI hoặc thêm mới ở nút phía trên.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleNotes.map((note) => (
            <article key={note.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 break-words">{note.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {note.subject} · {new Date(note.updatedAt).toLocaleDateString('vi-VN')} ·{' '}
                    <span
                      className={
                        note.status === 'done'
                          ? 'text-emerald-700 font-medium'
                          : note.status === 'in_progress'
                            ? 'text-amber-700 font-medium'
                            : 'text-slate-700 font-medium'
                      }
                    >
                      {STATUS_LABELS[note.status]}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(note.id)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg cursor-pointer shrink-0"
                  aria-label="Xóa ghi chú"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                {note.content}
              </p>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {(['todo', 'in_progress', 'done'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleStatusChange(note.id, st)}
                      className={`min-h-[36px] px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                        note.status === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {STATUS_LABELS[st]}
                    </button>
                  ))}
                </div>
                {note.conversationId && (
                  <button
                    type="button"
                    onClick={() => onOpenConversation(note.conversationId!)}
                    className="min-h-[36px] px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                  >
                    Mở lại bài chat →
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
