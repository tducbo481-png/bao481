import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Bot, Clock, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { TaskCategory } from '../types/timemaster.ts';
import {
  addDays,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  formatDurationVi,
  formatShortDate,
  getTodayDateStr,
  timeToMinutes,
} from '../utils/timeUtils.ts';

export function AnalyticsView() {
  const { workspace, setActiveNav } = useWorkspace();
  const timezone = workspace?.profile.settings.timezone || 'Asia/Ho_Chi_Minh';
  const todayStr = getTodayDateStr(timezone);
  const [compareRange, setCompareRange] = useState<'daily' | 'weekly'>('daily');

  const analytics = useMemo(() => {
    if (!workspace) {
      return {
        pieData: [],
        comparisonData: [],
        totalTrackedMinutes: 0,
        overdueMinutes: 0,
        idleGapMinutes: 0,
        overloadedDays: [] as string[],
        suggestions: [] as string[],
      };
    }

    const categoryMins: Record<TaskCategory, number> = {
      work: 0,
      study: 0,
      health: 0,
      personal: 0,
      leisure: 0,
      rest: 0,
    };

    for (const ev of workspace.events) {
      const mins = Math.max(15, timeToMinutes(ev.endTime) - timeToMinutes(ev.startTime));
      categoryMins[ev.category] += mins;
    }

    for (const s of workspace.pomodoroSessions) {
      if (s.mode === 'focus') {
        const linked = workspace.tasks.find((t) => t.id === s.taskId);
        const cat: TaskCategory = linked?.category ?? 'work';
        categoryMins[cat] += s.durationMinutes;
      } else {
        categoryMins.rest += s.durationMinutes;
      }
    }

    const pieData = (Object.entries(categoryMins) as [TaskCategory, number][])
      .filter(([, mins]) => mins > 0)
      .map(([cat, mins]) => ({
        category: cat,
        name: CATEGORY_LABELS[cat],
        value: mins,
        color: CATEGORY_COLORS[cat],
      }));

    const totalTrackedMinutes = Object.values(categoryMins).reduce((a, b) => a + b, 0);

    // Comparison bar chart
    const comparisonData =
      compareRange === 'daily'
        ? Array.from({ length: 7 }, (_, i) => {
            const d = addDays(todayStr, i - 6);
            const focusMins = workspace.pomodoroSessions
              .filter((p) => p.mode === 'focus' && p.date === d)
              .reduce((s, p) => s + p.durationMinutes, 0);
            const eventMins = workspace.events
              .filter((e) => e.date === d)
              .reduce((s, e) => s + Math.max(15, timeToMinutes(e.endTime) - timeToMinutes(e.startTime)), 0);
            const doneTasks = workspace.tasks.filter(
              (t) => t.status === 'done' && (t.completedAt?.slice(0, 10) === d || t.dueDate === d)
            ).length;
            return {
              name: formatShortDate(d),
              activeMinutes: focusMins + eventMins,
              tasksDone: doneTasks,
            };
          })
        : [3, 2, 1, 0].map((wOffset) => {
            const start = addDays(todayStr, -(wOffset * 7 + 6));
            const end = addDays(todayStr, -(wOffset * 7));
            const focusMins = workspace.pomodoroSessions
              .filter((p) => p.mode === 'focus' && p.date >= start && p.date <= end)
              .reduce((s, p) => s + p.durationMinutes, 0);
            const eventMins = workspace.events
              .filter((e) => e.date >= start && e.date <= end)
              .reduce((s, e) => s + Math.max(15, timeToMinutes(e.endTime) - timeToMinutes(e.startTime)), 0);
            const doneTasks = workspace.tasks.filter(
              (t) => t.status === 'done' && t.dueDate >= start && t.dueDate <= end
            ).length;
            return {
              name: `Tuần ${formatShortDate(start)}`,
              activeMinutes: focusMins + eventMins,
              tasksDone: doneTasks,
            };
          });

    // Waste & Overload analysis
    const overdueTasks = workspace.tasks.filter((t) => t.status === 'overdue');
    const overdueMinutes = overdueTasks.reduce((s, t) => s + t.estimatedMinutes, 0);

    // Fragmented idle gaps today between events (e.g., 15-45 min unscheduled gaps between events)
    const todayEvents = workspace.events
      .filter((e) => e.date === todayStr)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    let idleGapMinutes = 0;
    for (let i = 0; i < todayEvents.length - 1; i++) {
      const gap = timeToMinutes(todayEvents[i + 1].startTime) - timeToMinutes(todayEvents[i].endTime);
      if (gap > 15 && gap <= 60) idleGapMinutes += gap;
    }

    const minutesByDay = new Map<string, number>();
    for (const ev of workspace.events) {
      const prev = minutesByDay.get(ev.date) ?? 0;
      minutesByDay.set(ev.date, prev + Math.max(15, timeToMinutes(ev.endTime) - timeToMinutes(ev.startTime)));
    }
    const overloadedDays = Array.from(minutesByDay.entries())
      .filter(([, mins]) => mins > 480)
      .map(([d]) => d);

    const suggestions: string[] = [];
    if (overdueTasks.length > 0) {
      suggestions.push(
        `Bạn có ${overdueTasks.length} công việc quá hạn (ước tính ${formatDurationVi(overdueMinutes)}). Nên gom vào khối giờ sáng mai để dứt điểm.`
      );
    }
    if (idleGapMinutes > 0) {
      suggestions.push(
        `Phát hiện ${formatDurationVi(idleGapMinutes)} khoảng trống vụn giữa các lịch hẹn hôm nay — có thể tận dụng cho thói quen đọc sách hoặc xử lý checklist ngắn.`
      );
    }
    if (categoryMins.rest + categoryMins.health < totalTrackedMinutes * 0.15 && totalTrackedMinutes > 0) {
      suggestions.push(
        'Tỷ lệ thời gian cho Sức khỏe & Nghỉ ngơi đang dưới 15%. Hãy bổ sung tối thiểu 30 phút vận động hoặc nghỉ phục hồi.'
      );
    }
    if (overloadedDays.length > 0) {
      suggestions.push(
        `Ngày ${overloadedDays.map(formatShortDate).join(', ')} có lịch trình vượt 8 giờ/ngày. Cân nhắc giãn bớt việc ưu tiên thấp.`
      );
    }
    if (suggestions.length === 0) {
      suggestions.push(
        'Phân bổ thời gian của bạn đang ở trạng thái cân bằng tốt. Tiếp tục duy trì nhịp Pomodoro và kiểm tra thói quen cuối ngày.'
      );
    }

    return {
      pieData,
      comparisonData,
      totalTrackedMinutes,
      overdueMinutes,
      idleGapMinutes,
      overloadedDays,
      suggestions,
    };
  }, [compareRange, todayStr, workspace]);

  if (!workspace) return null;

  return (
    <div className="space-y-6">
      {/* Top Insight Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Tổng thời gian đã phân bổ</p>
          <p className="text-2xl font-bold tabular-nums mt-1.5">
            {formatDurationVi(analytics.totalTrackedMinutes)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Từ sự kiện lịch & phiên tập trung</p>
        </div>
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Khoảng trống phân mảnh hôm nay</p>
          <p className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-1.5">
            {formatDurationVi(analytics.idleGapMinutes)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Thời gian xen giữa các lịch dễ bị lãng phí</p>
        </div>
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Tồn đọng quá hạn</p>
          <p
            className={`text-2xl font-bold tabular-nums mt-1.5 ${
              analytics.overdueMinutes > 0 ? 'text-red-600 dark:text-red-400' : ''
            }`}
          >
            {formatDurationVi(analytics.overdueMinutes)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Khối lượng cần ưu tiên giải phóng</p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Life Balance Pie Chart */}
        <div className="lg:col-span-5 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col">
          <h3 className="text-base font-semibold">Phân bổ thời gian & Cân bằng cuộc sống</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Tỷ trọng thời gian dành cho công việc, học tập, sức khỏe, giải trí và nghỉ ngơi
          </p>

          {analytics.pieData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 py-10">
              Chưa có dữ liệu thời gian để vẽ biểu đồ.
            </div>
          ) : (
            <>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={2}
                    >
                      {analytics.pieData.map((entry) => (
                        <Cell key={entry.category} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => formatDurationVi(Number(val ?? 0))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                {analytics.pieData.map((item) => (
                  <div key={item.category} className="flex items-center justify-between text-xs py-1">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatDurationVi(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Productivity Comparison Bar Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-semibold">So sánh năng suất theo ngày và tuần</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tổng phút tập trung & thực thi theo lịch
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setCompareRange('daily')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                  compareRange === 'daily'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                7 ngày qua
              </button>
              <button
                type="button"
                onClick={() => setCompareRange('weekly')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                  compareRange === 'weekly'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                4 tuần qua
              </button>
            </div>
          </div>

          <div className="h-64 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.comparisonData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="activeMinutes" name="Phút hiệu quả" fill="#4F46E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recommendations */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-base font-semibold">Phát hiện lãng phí & Đề xuất tối ưu lịch trình</h3>
          </div>
          <button
            type="button"
            onClick={() => setActiveNav('ai')}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>Nhờ AI tối ưu lịch trình</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {analytics.suggestions.map((tip, idx) => (
            <div key={idx} className="py-3 flex items-start gap-3 text-sm text-slate-700 dark:text-slate-300">
              {idx === 0 && analytics.overdueMinutes > 0 ? (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              )}
              <span>{tip}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
