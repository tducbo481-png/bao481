import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  Circle,
  Flame,
  Play,
  Timer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import {
  addDays,
  calculateHabitStreak,
  CATEGORY_LABELS,
  formatDurationVi,
  formatShortDate,
  formatVietnameseDate,
  getGreetingByHour,
  getTodayDateStr,
  PRIORITY_LABELS,
  timeToMinutes,
} from '../utils/timeUtils.ts';

export function DashboardView() {
  const {
    workspace,
    setActiveNav,
    editTask,
    setFocusedTaskForPomodoro,
  } = useWorkspace();

  const [now, setNow] = useState(() => new Date());
  const [chartRange, setChartRange] = useState<'day' | 'week' | 'month'>('week');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const timezone = workspace?.profile.settings.timezone || 'Asia/Ho_Chi_Minh';
  const todayStr = getTodayDateStr(timezone);

  const timeFormatted = useMemo(() => {
    try {
      return now.toLocaleTimeString('vi-VN', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
    } catch {
      return now.toTimeString().slice(0, 8);
    }
  }, [now, timezone]);

  const currentHour = useMemo(() => {
    try {
      const h = Number(
        new Intl.DateTimeFormat('en-US', {
          timeZone: timezone,
          hour: 'numeric',
          hour12: false,
        }).format(now)
      );
      return Number.isFinite(h) ? h : now.getHours();
    } catch {
      return now.getHours();
    }
  }, [now, timezone]);

  const stats = useMemo(() => {
    if (!workspace) {
      return {
        todayTotal: 0,
        todayDone: 0,
        todayRemaining: 0,
        completionPct: 0,
        usedMinutes: 0,
        remainingDayMinutes: 0,
        topStreak: 0,
        habitsDoneToday: 0,
      };
    }

    const todayTasks = workspace.tasks.filter(
      (t) => t.dueDate === todayStr || t.startDate === todayStr || t.status === 'overdue'
    );
    const todayDone = todayTasks.filter((t) => t.status === 'done').length;
    const todayTotal = todayTasks.length;
    const todayRemaining = Math.max(0, todayTotal - todayDone);
    const completionPct = todayTotal > 0 ? Math.round((todayDone / todayTotal) * 100) : 0;

    const focusMinutesToday = workspace.pomodoroSessions
      .filter((s) => s.mode === 'focus' && s.date === todayStr)
      .reduce((acc, s) => acc + s.durationMinutes, 0);

    const nowMins = currentHour * 60 + now.getMinutes();
    const eventMinutesElapsedToday = workspace.events
      .filter((e) => e.date === todayStr)
      .reduce((acc, e) => {
        const s = timeToMinutes(e.startTime);
        const end = timeToMinutes(e.endTime);
        if (end <= nowMins) return acc + Math.max(0, end - s);
        if (s < nowMins && end > nowMins) return acc + (nowMins - s);
        return acc;
      }, 0);

    const usedMinutes = Math.max(focusMinutesToday, eventMinutesElapsedToday);
    const remainingDayMinutes = Math.max(0, 23 * 60 - nowMins);

    const topStreak = workspace.habits.reduce(
      (max, h) => Math.max(max, calculateHabitStreak(h, todayStr)),
      0
    );
    const habitsDoneToday = workspace.habits.filter((h) => h.completedDates.includes(todayStr)).length;

    return {
      todayTotal,
      todayDone,
      todayRemaining,
      completionPct,
      usedMinutes,
      remainingDayMinutes,
      topStreak,
      habitsDoneToday,
    };
  }, [currentHour, now, todayStr, workspace]);

  const chartData = useMemo((): {
    name: string;
    focus: number;
    scheduled?: number;
    completed?: number;
  }[] => {
    if (!workspace) return [];
    if (chartRange === 'day') {
      const buckets = [
        { label: '06-10h', start: 6, end: 10 },
        { label: '10-14h', start: 10, end: 14 },
        { label: '14-18h', start: 14, end: 18 },
        { label: '18-22h', start: 18, end: 22 },
      ];
      return buckets.map((b) => {
        const eventMins = workspace.events
          .filter((e) => e.date === todayStr)
          .reduce((sum, e) => {
            const h = Number(e.startTime.split(':')[0]);
            if (h >= b.start && h < b.end) {
              return sum + Math.max(15, timeToMinutes(e.endTime) - timeToMinutes(e.startTime));
            }
            return sum;
          }, 0);
        const focusMins = workspace.pomodoroSessions
          .filter((p) => p.mode === 'focus' && p.date === todayStr)
          .reduce((sum, p) => {
            const h = new Date(p.completedAt).getHours();
            return h >= b.start && h < b.end ? sum + p.durationMinutes : sum;
          }, 0);
        return {
          name: b.label,
          focus: focusMins,
          scheduled: eventMins,
        };
      });
    }

    if (chartRange === 'week') {
      return Array.from({ length: 7 }, (_, i) => {
        const d = addDays(todayStr, i - 6);
        const focusMins = workspace.pomodoroSessions
          .filter((p) => p.mode === 'focus' && p.date === d)
          .reduce((sum, p) => sum + p.durationMinutes, 0);
        const tasksDone = workspace.tasks.filter(
          (t) => t.status === 'done' && (t.completedAt?.slice(0, 10) === d || t.dueDate === d)
        ).length;
        return {
          name: formatShortDate(d),
          focus: focusMins,
          completed: tasksDone * 25,
        };
      });
    }

    // Month: 4 weeks
    return [3, 2, 1, 0].map((weekOffset) => {
      const start = addDays(todayStr, -(weekOffset * 7 + 6));
      const end = addDays(todayStr, -(weekOffset * 7));
      const focusMins = workspace.pomodoroSessions
        .filter((p) => p.mode === 'focus' && p.date >= start && p.date <= end)
        .reduce((sum, p) => sum + p.durationMinutes, 0);
      const tasksDone = workspace.tasks.filter(
        (t) => t.status === 'done' && t.dueDate >= start && t.dueDate <= end
      ).length;
      return {
        name: `${formatShortDate(start)}`,
        focus: focusMins,
        completed: tasksDone * 25,
      };
    });
  }, [chartRange, todayStr, workspace]);

  if (!workspace) return null;

  const priorityRank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
  const urgentTasks = workspace.tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => {
      if (a.status === 'overdue' && b.status !== 'overdue') return -1;
      if (b.status === 'overdue' && a.status !== 'overdue') return 1;
      return (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3);
    })
    .slice(0, 5);

  const upcomingEvents = workspace.events
    .filter((e) => e.date >= todayStr)
    .sort((a, b) => `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`))
    .slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Greeting & Live Clock Header */}
      <section className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formatVietnameseDate(todayStr)}
          </p>
          <h2 className="text-2xl font-bold tracking-tight mt-1">
            {getGreetingByHour(currentHour)}, {workspace.profile.name}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Hôm nay bạn có <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{stats.todayRemaining}</span> công việc còn lại và{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{workspace.habits.length - stats.habitsDoneToday}</span> thói quen cần duy trì.
          </p>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-left md:text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">Giờ hiện tại</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
              {timeFormatted}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('ai')}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>AI Lập lịch</span>
          </button>
        </div>
      </section>

      {/* 4 KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Công việc hôm nay</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="text-2xl font-bold tabular-nums">{stats.todayTotal}</p>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.todayDone} xong · {stats.todayRemaining} chờ
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all"
              style={{ width: `${stats.completionPct}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Hoàn thành mục tiêu ngày</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
              {stats.completionPct}%
            </p>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {stats.completionPct >= 75 ? 'Tiến độ tốt' : 'Cần tập trung'}
            </span>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Tính theo việc hoàn thành trên tổng việc trong ngày
          </p>
        </div>

        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Thời gian đã dùng / Còn lại</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tabular-nums">{formatDurationVi(stats.usedMinutes)}</p>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              Còn {formatDurationVi(stats.remainingDayMinutes)}
            </span>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Gồm phiên Pomodoro & sự kiện đã diễn ra
          </p>
        </div>

        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Chuỗi duy trì thói quen</p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="text-2xl font-bold tabular-nums flex items-center gap-1.5">
              <Flame className="w-5 h-5 text-amber-500" />
              <span>{stats.topStreak} ngày</span>
            </p>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.habitsDoneToday}/{workspace.habits.length} hôm nay
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('habits')}
            className="mt-3 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Đánh dấu thói quen ngay
          </button>
        </div>
      </section>

      {/* Main Split: Performance Chart + Upcoming Schedule */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Productivity Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-semibold">Thống kê hiệu suất & tập trung</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Phút tập trung Pomodoro và khối lượng hoàn thành (đơn vị: phút)
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  { id: 'day', label: 'Ngày' },
                  { id: 'week', label: 'Tuần' },
                  { id: 'month', label: 'Tháng' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartRange(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    chartRange === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="focus" name="Tập trung (phút)" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                {chartRange === 'day' ? (
                  <Bar dataKey="scheduled" name="Đã lên lịch (phút)" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                ) : (
                  <Bar dataKey="completed" name="Giá trị hoàn thành" fill="#10B981" radius={[6, 6, 0, 0]} />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Upcoming Schedule */}
        <div className="lg:col-span-5 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">Lịch trình sắp tới</h3>
              <button
                type="button"
                onClick={() => setActiveNav('calendar')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Xem lịch</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingEvents.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500">
                Chưa có sự kiện nào sắp tới. Hãy lên lịch khung giờ làm việc để bảo vệ sự tập trung.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {ev.title}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span className="tabular-nums">
                          {ev.date === todayStr ? 'Hôm nay' : formatShortDate(ev.date)} · {ev.startTime}–{ev.endTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[ev.category]}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveNav('pomodoro')}
            className="mt-4 w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Timer className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Mở đồng hồ tập trung Pomodoro</span>
          </button>
        </div>
      </section>

      {/* Priority Tasks */}
      <section className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold">Công việc quan trọng cần ưu tiên</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tự động xếp hạng theo việc quá hạn và mức độ khẩn cấp
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('tasks')}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Quản lý tất cả</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {urgentTasks.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Tuyệt vời! Bạn đã hoàn thành toàn bộ các công việc ưu tiên.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {urgentTasks.map((task) => (
              <div
                key={task.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => editTask(task.id, { status: 'done' })}
                    className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors cursor-pointer"
                    aria-label={`Đánh dấu hoàn thành ${task.title}`}
                  >
                    {task.status === 'done' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {task.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span
                        className={`font-medium ${
                          task.status === 'overdue'
                            ? 'text-red-600 dark:text-red-400'
                            : task.priority === 'urgent'
                            ? 'text-red-600 dark:text-red-400'
                            : task.priority === 'high'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {task.status === 'overdue' ? 'Quá hạn' : `Ưu tiên ${PRIORITY_LABELS[task.priority]}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_LABELS[task.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Hạn {formatShortDate(task.dueDate)}
                        {task.dueTime ? ` (${task.dueTime})` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{task.estimatedMinutes} phút</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFocusedTaskForPomodoro(task.id);
                    setActiveNav('pomodoro');
                  }}
                  className="self-start sm:self-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Tập trung</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
