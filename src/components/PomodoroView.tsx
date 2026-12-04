import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import { formatDurationVi, getTodayDateStr } from '../utils/timeUtils.ts';

type PomodoroMode = 'focus' | 'short_break' | 'long_break';

function playCompletionTone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
  } catch {
    // ignore audio restrictions
  }
}

export function PomodoroView() {
  const {
    workspace,
    focusedTaskForPomodoro,
    setFocusedTaskForPomodoro,
    recordPomodoro,
    updateProfile,
  } = useWorkspace();

  const settings = workspace?.profile.settings;
  const timezone = settings?.timezone || 'Asia/Ho_Chi_Minh';
  const todayStr = getTodayDateStr(timezone);

  const [mode, setMode] = useState<PomodoroMode>('focus');
  const [focusMins, setFocusMins] = useState(settings?.pomodoroFocusMinutes ?? 25);
  const [shortBreakMins, setShortBreakMins] = useState(settings?.pomodoroShortBreakMinutes ?? 5);
  const [longBreakMins, setLongBreakMins] = useState(settings?.pomodoroLongBreakMinutes ?? 15);
  const [selectedTaskId, setSelectedTaskId] = useState<string>(focusedTaskForPomodoro || '');
  const [running, setRunning] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);

  const modeDurationMinutes = mode === 'focus' ? focusMins : mode === 'short_break' ? shortBreakMins : longBreakMins;
  const totalSeconds = modeDurationMinutes * 60;
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const hasCompletedRef = useRef(false);

  useEffect(() => {
    if (focusedTaskForPomodoro) {
      setSelectedTaskId(focusedTaskForPomodoro);
    }
  }, [focusedTaskForPomodoro]);

  useEffect(() => {
    if (!running) {
      setSecondsLeft(modeDurationMinutes * 60);
    }
  }, [modeDurationMinutes, mode]);

  useEffect(() => {
    if (!running) return;
    hasCompletedRef.current = false;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setRunning(false);
          if (!hasCompletedRef.current) {
            hasCompletedRef.current = true;
            playCompletionTone();
            const linkedTask = workspace?.tasks.find((t) => t.id === selectedTaskId);
            void recordPomodoro({
              mode,
              durationMinutes: modeDurationMinutes,
              date: todayStr,
              taskId: mode === 'focus' && linkedTask ? linkedTask.id : undefined,
              taskTitle: mode === 'focus' && linkedTask ? linkedTask.title : undefined,
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, modeDurationMinutes, recordPomodoro, running, selectedTaskId, todayStr, workspace?.tasks]);

  const stats = useMemo(() => {
    if (!workspace) return { todaySessions: 0, todayMinutes: 0, totalSessions: 0 };
    const focusSessions = workspace.pomodoroSessions.filter((s) => s.mode === 'focus');
    const todayFocus = focusSessions.filter((s) => s.date === todayStr);
    return {
      todaySessions: todayFocus.length,
      todayMinutes: todayFocus.reduce((sum, s) => sum + s.durationMinutes, 0),
      totalSessions: focusSessions.length,
    };
  }, [todayStr, workspace]);

  if (!workspace) return null;

  const minsDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsDisplay = String(secondsLeft % 60).padStart(2, '0');
  const progress = totalSeconds > 0 ? (totalSeconds - secondsLeft) / totalSeconds : 0;
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft(modeDurationMinutes * 60);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      settings: {
        ...workspace.profile.settings,
        pomodoroFocusMinutes: focusMins,
        pomodoroShortBreakMinutes: shortBreakMins,
        pomodoroLongBreakMinutes: longBreakMins,
      },
    });
    setShowCustom(false);
    setRunning(false);
    setSecondsLeft((mode === 'focus' ? focusMins : mode === 'short_break' ? shortBreakMins : longBreakMins) * 60);
  };

  const handleRecordEarly = async () => {
    const elapsedMins = Math.max(1, Math.round((totalSeconds - secondsLeft) / 60));
    setRunning(false);
    setSecondsLeft(totalSeconds);
    const linkedTask = workspace.tasks.find((t) => t.id === selectedTaskId);
    await recordPomodoro({
      mode,
      durationMinutes: elapsedMins,
      date: todayStr,
      taskId: mode === 'focus' && linkedTask ? linkedTask.id : undefined,
      taskTitle: mode === 'focus' && linkedTask ? linkedTask.title : undefined,
    });
  };

  const openTasks = workspace.tasks.filter((t) => t.status !== 'done');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Timer Column */}
      <div className="lg:col-span-7 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 flex flex-col items-center">
        {/* Mode Switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full max-w-md">
          {(
            [
              { id: 'focus', label: `Tập trung (${focusMins}p)` },
              { id: 'short_break', label: `Nghỉ ngắn (${shortBreakMins}p)` },
              { id: 'long_break', label: `Nghỉ dài (${longBreakMins}p)` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRunning(false);
                setMode(tab.id);
              }}
              className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Circular Timer */}
        <div className="relative my-8 flex items-center justify-center">
          <svg className="w-64 h-64 -rotate-90" viewBox="0 0 256 256" aria-hidden="true">
            <circle
              cx="128"
              cy="128"
              r={radius}
              stroke="currentColor"
              strokeWidth="10"
              fill="none"
              className="text-slate-100 dark:text-slate-800"
            />
            <circle
              cx="128"
              cy="128"
              r={radius}
              stroke={mode === 'focus' ? '#4F46E5' : '#16A34A'}
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {mode === 'focus' ? 'Đang tập trung' : mode === 'short_break' ? 'Nghỉ ngắn' : 'Nghỉ dài'}
            </span>
            <span className="font-mono text-5xl font-bold tracking-tight tabular-nums mt-1">
              {minsDisplay}:{secsDisplay}
            </span>
          </div>
        </div>

        {/* Task Selector */}
        <div className="w-full max-w-md mb-6">
          <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Ghi nhận thời gian tập trung cho công việc
          </label>
          <select
            value={selectedTaskId}
            onChange={(e) => {
              setSelectedTaskId(e.target.value);
              setFocusedTaskForPomodoro(e.target.value || null);
            }}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
          >
            <option value="">Tập trung tự do (không gắn công việc)</option>
            {openTasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title} (Đã tập trung {t.actualFocusMinutes}p)
              </option>
            ))}
          </select>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {!running ? (
            <button
              type="button"
              onClick={() => setRunning(true)}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>{secondsLeft < totalSeconds ? 'Tiếp tục' : 'Bắt đầu'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setRunning(false)}
              className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Tạm dừng</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Đặt lại</span>
          </button>

          {secondsLeft < totalSeconds && (
            <button
              type="button"
              onClick={handleRecordEarly}
              className="px-4 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Ghi nhận ngay</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowCustom((v) => !v)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Tùy chỉnh</span>
          </button>
        </div>

        {/* Custom Time Settings */}
        {showCustom && (
          <form
            onSubmit={handleSaveSettings}
            className="mt-6 w-full max-w-md p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tùy chỉnh thời lượng Pomodoro (phút)
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Tập trung</label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={focusMins}
                  onChange={(e) => setFocusMins(Number(e.target.value) || 25)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Nghỉ ngắn</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={shortBreakMins}
                  onChange={(e) => setShortBreakMins(Number(e.target.value) || 5)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Nghỉ dài</label>
                <input
                  type="number"
                  min={5}
                  max={60}
                  value={longBreakMins}
                  onChange={(e) => setLongBreakMins(Number(e.target.value) || 15)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium cursor-pointer"
              >
                Lưu cấu hình
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Right Column: Stats & Recent Focus History */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="h-36 bg-slate-100 dark:bg-slate-900 relative">
            {!bgFailed && (
              <img
                src="/src/assets/images/focus_calm_workspace_1796354162589.jpg"
                alt="Không gian tập trung yên tĩnh"
                referrerPolicy="no-referrer"
                onError={() => setBgFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="p-5 grid grid-cols-3 gap-3 divide-x divide-slate-100 dark:divide-slate-800 text-center">
            <div>
              <p className="text-xs text-slate-500">Phiên hôm nay</p>
              <p className="text-xl font-bold tabular-nums mt-1">{stats.todaySessions}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Tập trung hôm nay</p>
              <p className="text-xl font-bold tabular-nums mt-1">{formatDurationVi(stats.todayMinutes)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Tổng số phiên</p>
              <p className="text-xl font-bold tabular-nums mt-1">{stats.totalSessions}</p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold mb-3">Lịch sử phiên tập trung gần đây</h3>
          {workspace.pomodoroSessions.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Chưa có phiên nào được ghi nhận. Hãy bắt đầu phiên Pomodoro đầu tiên.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {[...workspace.pomodoroSessions]
                .reverse()
                .slice(0, 10)
                .map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {s.taskTitle || (s.mode === 'focus' ? 'Tập trung tự do' : 'Nghỉ phục hồi')}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {s.date} · {new Date(s.completedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0">
                      +{s.durationMinutes} phút
                    </span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
