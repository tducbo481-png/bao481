import React, { useMemo, useState } from 'react';
import { Bell, Check, Flame, Pencil, Plus, Trash2, X } from 'lucide-react';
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
import type { Habit, TaskCategory } from '../types/timemaster.ts';
import {
  addDays,
  calculateHabitStreak,
  CATEGORY_LABELS,
  formatShortDate,
  getTodayDateStr,
} from '../utils/timeUtils.ts';

export function HabitTrackerView() {
  const { workspace, addHabit, editHabit, toggleHabit, removeHabit } = useWorkspace();
  const timezone = workspace?.profile.settings.timezone || 'Asia/Ho_Chi_Minh';
  const todayStr = getTodayDateStr(timezone);

  const [chartMode, setChartMode] = useState<'week' | 'month'>('week');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TaskCategory>('health');
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(7);
  const [reminderTime, setReminderTime] = useState('08:00');

  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(todayStr, i - 6)),
    [todayStr]
  );

  const chartData = useMemo(() => {
    if (!workspace || workspace.habits.length === 0) return [];
    const totalHabits = workspace.habits.length;
    if (chartMode === 'week') {
      return last7Days.map((d) => {
        const doneCount = workspace.habits.filter((h) => h.completedDates.includes(d)).length;
        return {
          name: formatShortDate(d),
          rate: Math.round((doneCount / totalHabits) * 100),
          count: doneCount,
        };
      });
    }
    // 4 weeks summary
    return [3, 2, 1, 0].map((wOffset) => {
      const start = addDays(todayStr, -(wOffset * 7 + 6));
      let possible = totalHabits * 7;
      let actual = 0;
      for (let i = 0; i < 7; i++) {
        const day = addDays(start, i);
        actual += workspace.habits.filter((h) => h.completedDates.includes(day)).length;
      }
      return {
        name: `Tuần ${formatShortDate(start)}`,
        rate: possible > 0 ? Math.round((actual / possible) * 100) : 0,
        count: actual,
      };
    });
  }, [chartMode, last7Days, todayStr, workspace]);

  if (!workspace) return null;

  const overallStats = useMemo(() => {
    const total = workspace.habits.length;
    if (total === 0) return { doneToday: 0, avgRate7d: 0, bestStreak: 0 };
    const doneToday = workspace.habits.filter((h) => h.completedDates.includes(todayStr)).length;
    let hits = 0;
    for (const d of last7Days) {
      hits += workspace.habits.filter((h) => h.completedDates.includes(d)).length;
    }
    const avgRate7d = Math.round((hits / (total * 7)) * 100);
    const bestStreak = workspace.habits.reduce(
      (max, h) => Math.max(max, calculateHabitStreak(h, todayStr)),
      0
    );
    return { doneToday, avgRate7d, bestStreak };
  }, [last7Days, todayStr, workspace.habits]);

  const openCreate = () => {
    setEditingHabit(null);
    setTitle('');
    setDescription('');
    setCategory('health');
    setTargetDaysPerWeek(7);
    setReminderTime('08:00');
    setModalOpen(true);
  };

  const openEdit = (h: Habit) => {
    setEditingHabit(h);
    setTitle(h.title);
    setDescription(h.description);
    setCategory(h.category);
    setTargetDaysPerWeek(h.targetDaysPerWeek);
    setReminderTime(h.reminderTime);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      description: description.trim(),
      category,
      targetDaysPerWeek,
      reminderTime,
    };
    if (editingHabit) {
      await editHabit(editingHabit.id, payload);
    } else {
      await addHabit(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Hoàn thành hôm nay</p>
          <p className="text-2xl font-bold tabular-nums mt-1.5">
            {overallStats.doneToday} / {workspace.habits.length}
          </p>
        </div>
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Tỷ lệ duy trì 7 ngày</p>
          <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
            {overallStats.avgRate7d}%
          </p>
        </div>
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Chuỗi liên tiếp cao nhất</p>
            <p className="text-2xl font-bold tabular-nums mt-1.5 flex items-center gap-1.5">
              <Flame className="w-5 h-5 text-amber-500" />
              <span>{overallStats.bestStreak} ngày</span>
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm thói quen</span>
          </button>
        </div>
      </div>

      {/* Habit Check-in Grid */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Theo dõi thói quen hàng ngày</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Nhấn một lần vào ô ngày hoặc nút Hoàn thành để ghi nhận thói quen
            </p>
          </div>
        </div>

        {workspace.habits.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">Bạn chưa tạo thói quen nào.</p>
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium cursor-pointer"
            >
              Tạo thói quen đầu tiên
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                  <th className="py-3 px-5 font-medium">Thói quen</th>
                  {last7Days.map((d) => (
                    <th key={d} className="py-3 px-2 text-center font-medium tabular-nums">
                      {d === todayStr ? 'Hôm nay' : formatShortDate(d)}
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right font-medium">Chuỗi</th>
                  <th className="py-3 px-4 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {workspace.habits.map((habit) => {
                  const streak = calculateHabitStreak(habit, todayStr);
                  const doneToday = habit.completedDates.includes(todayStr);

                  return (
                    <tr key={habit.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {habit.title}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              <span>{CATEGORY_LABELS[habit.category]}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{habit.targetDaysPerWeek} ngày/tuần</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Bell className="w-3 h-3" />
                                {habit.reminderTime}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {last7Days.map((d) => {
                        const checked = habit.completedDates.includes(d);
                        return (
                          <td key={d} className="py-3.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => toggleHabit(habit.id, d)}
                              aria-label={`${habit.title} ngày ${d}`}
                              className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition-colors cursor-pointer ${
                                checked
                                  ? 'bg-emerald-600 text-white'
                                  : 'border border-slate-200 dark:border-slate-700 hover:border-indigo-400 text-transparent'
                              }`}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          </td>
                        );
                      })}

                      <td className="py-3.5 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                          <Flame className="w-4 h-4" />
                          {streak}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleHabit(habit.id, todayStr)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                              doneToday
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-indigo-600 text-white hover:bg-indigo-700'
                            }`}
                          >
                            {doneToday ? 'Đã đạt' : 'Hoàn thành'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(habit)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            aria-label="Sửa thói quen"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeHabit(habit.id)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                            aria-label="Xóa thói quen"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Progress Chart */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold">Biểu đồ tiến độ duy trì thói quen</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tỷ lệ % thói quen hoàn thành theo thời gian
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setChartMode('week')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                chartMode === 'week'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Theo tuần
            </button>
            <button
              type="button"
              onClick={() => setChartMode('month')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer ${
                chartMode === 'month'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Theo tháng
            </button>
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip />
              <Bar dataKey="rate" name="Tỷ lệ hoàn thành (%)" fill="#16A34A" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="w-full max-w-md bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">
                {editingHabit ? 'Chỉnh sửa thói quen' : 'Tạo thói quen mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Tên thói quen
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Đọc sách 30 phút"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Mô tả mục tiêu
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ghi chú ngắn..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Danh mục
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as TaskCategory)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngày/tuần
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={targetDaysPerWeek}
                    onChange={(e) => setTargetDaysPerWeek(Number(e.target.value) || 7)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Giờ nhắc
                  </label>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
                >
                  Lưu thói quen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
