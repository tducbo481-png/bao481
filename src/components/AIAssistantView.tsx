import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CalendarPlus,
  Loader2,
  Send,
  Sparkles,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { AIChatMessage, AIPlanBlock, TaskCategory } from '../types/timemaster.ts';
import { CATEGORY_LABELS, getTodayDateStr } from '../utils/timeUtils.ts';

const QUICK_PROMPTS = [
  'Hôm nay tôi nên làm gì trước?',
  'Tuần này tôi đã lãng phí bao nhiêu thời gian?',
  'Lịch trình hôm nay có bị quá tải không?',
  'Đề xuất kế hoạch cải thiện hiệu suất cá nhân',
];

const VALID_CATEGORIES = new Set<TaskCategory>(['work', 'study', 'health', 'personal', 'leisure', 'rest']);

export function AIAssistantView() {
  const { workspace, sendAIChat, generateAIDailyPlan, addEvent, pushToast, setActiveNav } =
    useWorkspace();

  const [messages, setMessages] = useState<AIChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Xin chào! Tôi là Trợ lý AI của TIME MASTER. Tôi đã đọc danh sách công việc, lịch trình, thói quen, mục tiêu và thời gian tập trung của bạn. Bạn muốn hỏi điều gì hoặc cần tôi lập lịch trình tối ưu cho hôm nay?',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const [planLoading, setPlanLoading] = useState(false);
  const [planResult, setPlanResult] = useState<{
    summary: string;
    overloadWarning: string;
    blocks: AIPlanBlock[];
  } | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [applyingPlan, setApplyingPlan] = useState(false);

  if (!workspace) return null;

  const todayStr = getTodayDateStr(workspace.profile.settings.timezone);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || chatLoading) return;

    const userMsg: AIChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!promptText) setInput('');
    setChatLoading(true);

    try {
      const reply = await sendAIChat(
        text,
        nextHistory.map((m) => ({ role: m.role, content: m.content }))
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: reply,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể kết nối Trợ lý AI.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: msg,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleGeneratePlan = async () => {
    setPlanLoading(true);
    setPlanError(null);
    try {
      const res = await generateAIDailyPlan();
      setPlanResult(res);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Không thể tạo lịch trình AI.');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleApplyPlanToCalendar = async () => {
    if (!planResult || planResult.blocks.length === 0) return;
    setApplyingPlan(true);
    try {
      for (const b of planResult.blocks) {
        const cat: TaskCategory = VALID_CATEGORIES.has(b.category) ? b.category : 'work';
        await addEvent({
          title: b.title,
          description: b.reason || 'Được sắp xếp bởi AI Daily Planner',
          date: todayStr,
          startTime: b.startTime,
          endTime: b.endTime,
          category: cat,
          linkedTaskId: b.linkedTaskId || undefined,
          reminderMinutes: workspace.profile.settings.eventReminderMinutes || 15,
        });
      }
      pushToast(`Đã thêm ${planResult.blocks.length} khung giờ vào Lịch trình hôm nay.`, 'success');
      setActiveNav('calendar');
    } finally {
      setApplyingPlan(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: AI Chat */}
      <div className="lg:col-span-7 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col h-[640px] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Trợ lý AI Quản lý Thời gian</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Phân tích công việc, phát hiện quá tải và tư vấn tối ưu hiệu suất theo dữ liệu thực tế
            </p>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 p-5 overflow-y-auto space-y-4">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100'
                }`}
              >
                {m.content}
              </div>
            </div>
          ))}
          {chatLoading && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 bg-slate-100 dark:bg-slate-800/80 text-slate-500 text-sm flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang phân tích dữ liệu của bạn...</span>
              </div>
            </div>
          )}
        </div>

        {/* Quick Prompts + Input */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-900/40">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={chatLoading}
                onClick={() => handleSend(q)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi trợ lý về lịch trình, công việc ưu tiên hoặc thói quen..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <button
              type="submit"
              disabled={chatLoading || !input.trim()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Gửi</span>
            </button>
          </form>
        </div>
      </div>

      {/* Right: AI Daily Planner */}
      <div className="lg:col-span-5 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">AI Daily Planner</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tự động sắp xếp lịch trình hợp lý cho hôm nay kèm giờ nghỉ phục hồi
            </p>
          </div>
          <button
            type="button"
            onClick={handleGeneratePlan}
            disabled={planLoading}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {planLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>Đề xuất lịch hôm nay</span>
          </button>
        </div>

        {planError && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs">
            {planError}
          </div>
        )}

        {!planResult && !planLoading && (
          <div className="py-12 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl px-4">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Nhấn nút <strong>Đề xuất lịch hôm nay</strong> để AI phân tích các việc còn lại, ưu tiên việc khẩn cấp và chèn thời gian nghỉ ngơi hợp lý.
            </p>
          </div>
        )}

        {planResult && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-900 p-3.5 rounded-xl">
              {planResult.summary}
            </p>

            {planResult.overloadWarning && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{planResult.overloadWarning}</span>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {planResult.blocks.map((block, idx) => (
                <div key={idx} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {block.title}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0">
                      {block.startTime}–{block.endTime}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {CATEGORY_LABELS[block.category] || 'Công việc'} · {block.reason}
                  </p>
                </div>
              ))}
            </div>

            {planResult.blocks.length > 0 && (
              <button
                type="button"
                onClick={handleApplyPlanToCalendar}
                disabled={applyingPlan}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                {applyingPlan ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CalendarPlus className="w-4 h-4" />
                )}
                <span>Áp dụng lịch trình này vào Lịch cá nhân</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
