import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Save, Trash2 } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { JournalMood } from '../types/timemaster.ts';
import { addDays, formatVietnameseDate, getTodayDateStr, MOOD_LABELS } from '../utils/timeUtils.ts';

export function JournalView() {
  const { workspace, saveJournal, removeJournal } = useWorkspace();
  const timezone = workspace?.profile.settings.timezone || 'Asia/Ho_Chi_Minh';
  const todayStr = getTodayDateStr(timezone);

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [mood, setMood] = useState<JournalMood>('good');
  const [doneToday, setDoneToday] = useState('');
  const [achievements, setAchievements] = useState('');
  const [improvements, setImprovements] = useState('');
  const [notes, setNotes] = useState('');

  const entryForDate = useMemo(
    () => workspace?.journals.find((j) => j.date === selectedDate),
    [selectedDate, workspace?.journals]
  );

  useEffect(() => {
    if (entryForDate) {
      setMood(entryForDate.mood);
      setDoneToday(entryForDate.doneToday);
      setAchievements(entryForDate.achievements);
      setImprovements(entryForDate.improvements);
      setNotes(entryForDate.notes);
    } else {
      setMood('good');
      setDoneToday('');
      setAchievements('');
      setImprovements('');
      setNotes('');
    }
  }, [entryForDate, selectedDate]);

  const monthDates = useMemo(() => {
    const d = new Date(`${selectedDate}T00:00:00`);
    const y = d.getFullYear();
    const m = d.getMonth();
    const first = new Date(y, m, 1);
    const weekday = first.getDay();
    const offset = weekday === 0 ? 6 : weekday - 1;
    const firstStr = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    const gridStart = addDays(firstStr, -offset);
    return Array.from({ length: 35 }, (_, i) => addDays(gridStart, i));
  }, [selectedDate]);

  if (!workspace) return null;

  const entryDatesSet = new Set(workspace.journals.map((j) => j.date));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveJournal({
      date: selectedDate,
      mood,
      doneToday,
      achievements,
      improvements,
      notes,
    });
  };

  const shiftMonth = (dir: -1 | 1) => {
    const d = new Date(`${selectedDate}T00:00:00`);
    d.setMonth(d.getMonth() + dir);
    setSelectedDate(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Calendar Picker + Recent Entries */}
      <div className="lg:col-span-4 space-y-6">
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">
              Tháng {selectedDate.slice(5, 7)}/{selectedDate.slice(0, 4)}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tháng trước"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tháng sau"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400 mb-2">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthDates.map((d) => {
              const inMonth = d.slice(0, 7) === selectedDate.slice(0, 7);
              const hasEntry = entryDatesSet.has(d);
              const isSelected = d === selectedDate;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`h-9 rounded-lg text-xs font-medium tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : hasEntry
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : inMonth
                      ? 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                      : 'text-slate-300 dark:text-slate-700'
                  }`}
                >
                  <span>{d.slice(8, 10)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold mb-3">Các trang nhật ký đã ghi</h3>
          {workspace.journals.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có trang nhật ký nào.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {[...workspace.journals]
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => setSelectedDate(j.date)}
                    className={`w-full py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer ${
                      j.date === selectedDate ? 'text-indigo-600 dark:text-indigo-400 font-semibold' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs tabular-nums">{j.date}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {j.achievements || j.doneToday || 'Nhật ký cá nhân'}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400 shrink-0">{MOOD_LABELS[j.mood]}</span>
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Editor */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-8 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold">Nhật ký ngày {selectedDate}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{formatVietnameseDate(selectedDate)}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {entryForDate && (
              <button
                type="button"
                onClick={() => removeJournal(entryForDate.id)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa</span>
              </button>
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Lưu nhật ký</span>
            </button>
          </div>
        </div>

        {/* Mood Selector */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            Tâm trạng hôm nay
          </label>
          <div className="flex flex-wrap gap-2">
            {(Object.entries(MOOD_LABELS) as [JournalMood, string][]).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMood(key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                  mood === key
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Những việc đã làm hôm nay
          </label>
          <textarea
            rows={3}
            value={doneToday}
            onChange={(e) => setDoneToday(e.target.value)}
            placeholder="Tóm tắt các đầu việc và hoạt động chính bạn đã hoàn thành..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Thành tựu nổi bật trong ngày
            </label>
            <textarea
              rows={3}
              value={achievements}
              onChange={(e) => setAchievements(e.target.value)}
              placeholder="Điều bạn tự hào nhất hôm nay là gì?"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Điều cần cải thiện
            </label>
            <textarea
              rows={3}
              value={improvements}
              onChange={(e) => setImprovements(e.target.value)}
              placeholder="Điểm nào làm mất thời gian hoặc cần điều chỉnh vào ngày mai?"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Ghi chú & chiêm nghiệm cá nhân
          </label>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ý tưởng, cảm nhận hoặc bài học rút ra..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 text-sm"
          />
        </div>
      </form>
    </div>
  );
}
