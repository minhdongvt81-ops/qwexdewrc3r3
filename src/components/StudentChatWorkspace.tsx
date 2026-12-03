import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronRight,
  HelpCircle,
  History,
  ImagePlus,
  Lightbulb,
  Lock,
  MessageSquarePlus,
  Send,
  Unlock,
  X,
} from 'lucide-react';
import { apiFetch, compressImageToDataUrl } from '../lib/api';
import {
  SUBJECT_OPTIONS,
  type AuthUser,
  type ChatMessage,
  type ConversationSummary,
  type SubjectOption,
} from '../../shared/types';

interface StudentChatWorkspaceProps {
  mode: 'chat' | 'tutor';
  user: AuthUser;
  onUserUpdate: (u: AuthUser) => void;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
  onOpenDrawer: () => void;
  initialConversationId?: string | null;
}

export default function StudentChatWorkspace({
  mode,
  user,
  onUserUpdate,
  drawerOpen,
  onCloseDrawer,
  onOpenDrawer,
  initialConversationId,
}: StudentChatWorkspaceProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConv, setActiveConv] = useState<ConversationSummary | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [subject, setSubject] = useState<SubjectOption>('Chung');
  const [inputText, setInputText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  async function loadConversationList(selectId?: string | null) {
    setLoadingList(true);
    try {
      const res = await apiFetch<{ conversations: ConversationSummary[] }>(
        `/api/conversations?mode=${mode}`
      );
      setConversations(res.conversations);
      if (selectId) {
        await selectConversation(selectId);
      } else if (res.conversations.length > 0 && !activeConv) {
        await selectConversation(res.conversations[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được lịch sử hội thoại.');
    } finally {
      setLoadingList(false);
    }
  }

  async function selectConversation(id: string) {
    setLoadingMessages(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ conversation: ConversationSummary; messages: ChatMessage[] }>(
        `/api/conversations/${id}`
      );
      setActiveConv(res.conversation);
      setSubject(res.conversation.subject);
      setMessages(res.messages);
      onCloseDrawer();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không mở được cuộc trò chuyện.');
    } finally {
      setLoadingMessages(false);
    }
  }

  useEffect(() => {
    setActiveConv(null);
    setMessages([]);
    setRewardBanner(null);
    setErrorMsg(null);
    loadConversationList(initialConversationId);
  }, [mode, initialConversationId]);

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  function startNewChat() {
    setActiveConv(null);
    setMessages([]);
    setSubject('Chung');
    setInputText('');
    setPendingImage(null);
    setErrorMsg(null);
    setRewardBanner(null);
    onCloseDrawer();
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setPendingImage(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không xử lý được ảnh đã chọn.');
    }
  }

  async function sendTurn(action: 'message' | 'hint' | 'continue' | 'solution') {
    if (sending) return;
    if (action === 'message' && !inputText.trim() && !pendingImage) {
      setErrorMsg('Em hãy nhập câu hỏi hoặc chọn ảnh bài tập trước nhé.');
      return;
    }

    setSending(true);
    setErrorMsg(null);
    setRewardBanner(null);

    const payloadText = action === 'message' ? inputText.trim() : '';
    const payloadImage = action === 'message' ? pendingImage : null;

    try {
      const res = await apiFetch<{
        blockedSolution: boolean;
        rewardNotice: string | null;
        user: AuthUser;
        conversation: ConversationSummary;
        messages: ChatMessage[];
      }>('/api/chat/turn', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConv?.id ?? null,
          action,
          text: payloadText,
          imageDataUrl: payloadImage,
          subject,
          mode,
        }),
      });

      if (action === 'message') {
        setInputText('');
        setPendingImage(null);
      }
      setActiveConv(res.conversation);
      setSubject(res.conversation.subject);
      setMessages(res.messages);
      onUserUpdate(res.user);
      if (res.rewardNotice) {
        setRewardBanner(res.rewardNotice);
      }

      // Refresh conversation list quietly
      const listRes = await apiFetch<{ conversations: ConversationSummary[] }>(
        `/api/conversations?mode=${mode}`
      );
      setConversations(listRes.conversations);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gửi tin nhắn thất bại.');
    } finally {
      setSending(false);
    }
  }

  async function handleSaveToNotebook() {
    if (!activeConv || messages.length === 0) return;
    const lastAssistant = [...messages].reverse().find((m) => m.sender === 'assistant');
    const firstStudent = messages.find((m) => m.sender === 'student');
    const content = [
      firstStudent ? `Đề bài / câu hỏi: ${firstStudent.content}` : '',
      lastAssistant ? `Gợi ý trọng tâm:\n${lastAssistant.content}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      await apiFetch('/api/student/notes', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: activeConv.id,
          subject: activeConv.subject,
          title: activeConv.title,
          content: content || activeConv.title,
        }),
      });
      setSavedNotice('Đã lưu vào Sổ tay ôn tập!');
      setTimeout(() => setSavedNotice(null), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không lưu được vào Sổ tay.');
    }
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white">
      <div className="p-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={startNewChat}
          className="flex-1 min-h-[44px] px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4 shrink-0" />
          <span>{mode === 'tutor' ? 'Phiên Tutor mới' : 'Cuộc trò chuyện mới'}</span>
        </button>
        <button
          type="button"
          onClick={onCloseDrawer}
          className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
          aria-label="Đóng lịch sử"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loadingList ? (
          <p className="p-3 text-xs text-slate-500">Đang tải lịch sử...</p>
        ) : conversations.length === 0 ? (
          <p className="p-4 text-xs text-slate-500 leading-relaxed">
            Chưa có cuộc trò chuyện nào. Em hãy đặt câu hỏi đầu tiên ở khung bên cạnh nhé.
          </p>
        ) : (
          conversations.map((conv) => {
            const isSelected = activeConv?.id === conv.id;
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => selectConversation(conv.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50 text-emerald-950 border border-emerald-200'
                    : 'hover:bg-slate-100 text-slate-800 border border-transparent'
                }`}
              >
                <p className="text-sm font-medium truncate">{conv.title}</p>
                <p className="mt-0.5 text-xs text-slate-500 truncate tabular-nums">
                  {conv.subject} · Bước {conv.currentStep} · {conv.selfAttemptCount} tự thử
                </p>
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="h-full flex relative overflow-hidden bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-72 shrink-0 border-r border-slate-200 h-full">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseDrawer}
          />
          <div className="relative w-80 max-w-[85vw] h-full bg-white shadow-xl z-10">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Chat Pane */}
      <section className="flex-1 flex flex-col min-w-0 h-full">
        {/* Sub-header strip (mobile history trigger + active problem context) */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-3 sm:px-5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onOpenDrawer}
              className="lg:hidden min-h-[40px] px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <History className="w-4 h-4" />
              <span>Lịch sử</span>
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {activeConv
                  ? activeConv.title
                  : mode === 'tutor'
                    ? 'AI Tutor · Luyện từng bước'
                    : 'Hỏi bài cùng AI ThinkBridge'}
              </p>
              <p className="text-xs text-slate-500 truncate tabular-nums">
                {activeConv
                  ? `${activeConv.subject} · Bước ${activeConv.currentStep} · Tự thử: ${activeConv.selfAttemptCount}`
                  : `${user.points} điểm · ${user.chestnuts} hạt dẻ`}
              </p>
            </div>
          </div>

          {activeConv && (
            <button
              type="button"
              onClick={handleSaveToNotebook}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span className="hidden sm:inline">Lưu Sổ tay</span>
            </button>
          )}
        </div>

        {/* Positive Feedback / Saved Banner */}
        {(rewardBanner || savedNotice) && (
          <div className="shrink-0 px-3 sm:px-5 pt-2">
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 font-medium">
              {rewardBanner || savedNotice}
            </div>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
          {loadingMessages ? (
            <div className="text-sm text-slate-500 py-8 text-center">Đang tải nội dung bài học...</div>
          ) : messages.length === 0 ? (
            <div className="max-w-xl mx-auto py-6 sm:py-10">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <h2 className="text-lg font-bold text-slate-900">
                  {mode === 'tutor'
                    ? 'Không gian AI Tutor từng bước'
                    : 'Chào ' + user.displayName + ', hôm nay em cần gỡ vướng bài nào?'}
                </h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Hãy gõ đề bài hoặc chụp ảnh bài tập gửi lên. AI sẽ gợi ý từng bước để em tự suy nghĩ trước. Mỗi lần em chủ động tự thử giải sẽ được cộng điểm và hạt dẻ.
                </p>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    'Giải giúp em phương trình x² - 5x + 6 = 0 theo từng bước',
                    'Hướng dẫn em cách lập dàn ý đoạn văn nghị luận về tính tự lập',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setInputText(sample)}
                      className="text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 text-xs text-slate-700 leading-relaxed transition-colors cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isStudent = msg.sender === 'student';
              const isBlocked = msg.actionType === 'solution_blocked';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isStudent ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed break-words whitespace-pre-wrap ${
                      isStudent
                        ? 'bg-emerald-700 text-white'
                        : isBlocked
                          ? 'bg-amber-50 text-amber-950 border border-amber-200'
                          : 'bg-white text-slate-900 border border-slate-200'
                    }`}
                  >
                    {msg.imageDataUrl && (
                      <div className="mb-2.5">
                        <img
                          src={msg.imageDataUrl}
                          alt="Ảnh bài tập học sinh gửi"
                          className="max-h-64 w-auto rounded-lg object-contain bg-slate-100"
                        />
                      </div>
                    )}
                    <p>{msg.content}</p>
                  </div>

                  {(msg.rewardPoints > 0 || msg.rewardChestnuts > 0) && msg.sender === 'assistant' && (
                    <span className="mt-1 text-xs text-emerald-700 font-medium tabular-nums">
                      +{msg.rewardPoints} điểm · +{msg.rewardChestnuts} hạt dẻ
                    </span>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start">
              <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-500">
                Thầy/cô AI đang đọc bài và chuẩn bị gợi ý...
              </div>
            </div>
          )}
          <div ref={bottomAnchorRef} />
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="shrink-0 px-3 sm:px-5 pb-2">
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-center justify-between gap-2"
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-red-700 font-semibold px-2 py-1 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        {/* Action Buttons & Composer */}
        <div className="shrink-0 bg-white border-t border-slate-200 px-3 sm:px-5 py-2.5 space-y-2.5">
          {activeConv && (
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <button
                type="button"
                disabled={sending}
                onClick={() => sendTurn('hint')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
                <span>Gợi ý thêm</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => sendTurn('continue')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5 text-emerald-700" />
                <span>Tiếp tục</span>
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => sendTurn('solution')}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  activeConv.selfAttemptCount >= 1
                    ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                    : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700'
                }`}
              >
                {activeConv.selfAttemptCount >= 1 ? (
                  <Unlock className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>Xem lời giải</span>
              </button>
              {activeConv.pendingCheckQuestion && (
                <span className="text-xs text-slate-500 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                  <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                  <span>Hãy thử trả lời câu hỏi gợi ý bên trên</span>
                </span>
              )}
            </div>
          )}

          {pendingImage && (
            <div className="flex items-center gap-3 p-2 rounded-lg bg-slate-50 border border-slate-200">
              <img
                src={pendingImage}
                alt="Ảnh xem trước"
                className="w-14 h-14 rounded object-cover border border-slate-200"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-slate-800 truncate">Đã đính kèm ảnh bài tập</p>
                <p className="text-xs text-slate-500">Em có thể viết thêm câu hỏi rồi bấm gửi.</p>
              </div>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="Xóa ảnh"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2">
            <select
              aria-label="Chọn môn học"
              value={subject}
              onChange={(e) => setSubject(e.target.value as SubjectOption)}
              disabled={Boolean(activeConv && activeConv.subject !== 'Chung')}
              className="hidden sm:block min-h-[44px] px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 shrink-0"
            >
              {SUBJECT_OPTIONS.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={sending}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer"
              aria-label="Tải ảnh bài tập"
              title="Tải ảnh bài tập"
            >
              <ImagePlus className="w-5 h-5" />
            </button>

            <textarea
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendTurn('message');
                }
              }}
              placeholder={
                activeConv
                  ? 'Nhập hướng làm hoặc câu trả lời thử của em...'
                  : 'Nhập đề bài hoặc câu hỏi của em...'
              }
              className="flex-1 min-h-[44px] max-h-32 px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 resize-none"
            />

            <button
              type="button"
              onClick={() => sendTurn('message')}
              disabled={sending || (!inputText.trim() && !pendingImage)}
              className="min-h-[44px] min-w-[44px] px-3 sm:px-4 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              aria-label="Gửi"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Gửi</span>
            </button>
          </div>

          <div className="sm:hidden flex items-center justify-between gap-2">
            <label className="text-xs text-slate-500">Môn học:</label>
            <select
              aria-label="Chọn môn học trên điện thoại"
              value={subject}
              onChange={(e) => setSubject(e.target.value as SubjectOption)}
              disabled={Boolean(activeConv && activeConv.subject !== 'Chung')}
              className="min-h-[36px] px-2 py-1 border border-slate-300 rounded-md bg-white text-xs font-medium text-slate-800"
            >
              {SUBJECT_OPTIONS.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
    </div>
  );
}
