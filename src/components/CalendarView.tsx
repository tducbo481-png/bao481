import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { CalendarEvent, TaskCategory } from '../types/timemaster.ts';
import {
  addDays,
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  detectEventConflicts,
  formatShortDate,
  formatVietnameseDate,
  getTodayDateStr,
  minutesToTime,
  timeToMinutes,
} from '../utils/timeUtils.ts';

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 -> 22:00

export function CalendarView() {
  const { workspace, addEvent, editEvent, removeEvent, pushToast } = useWorkspace();
  const timezone = workspace?.profile.settings.timezone || 'Asia/Ho_Chi_Minh';
  const weekStartsOn = workspace?.profile.settings.weekStartsOn || 'monday';
  const todayStr = getTodayDateStr(timezone);

  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(todayStr);
  const [dragEventId, setDragEventId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);

  // Event form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [category, setCategory] = useState<TaskCategory>('work');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState(15);
  const [location, setLocation] = useState('');

  const conflictIds = useMemo(
    () => (workspace ? detectEventConflicts(workspace.events) : new Set<string>()),
    [workspace]
  );

  const weekDates = useMemo(() => {
    const d = new Date(`${anchorDate}T00:00:00`);
    const day = d.getDay(); // 0 Sun..6 Sat
    const diff = weekStartsOn === 'monday' ? (day === 0 ? -6 : 1 - day) : -day;
    const start = addDays(anchorDate, diff);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [anchorDate, weekStartsOn]);

  const monthGridDates = useMemo(() => {
    const d = new Date(`${anchorDate}T00:00:00`);
    const year = d.getFullYear();
    const month = d.getMonth();
    const firstDay = new Date(year, month, 1);
    const firstWeekday = firstDay.getDay();
    const leadOffset = weekStartsOn === 'monday' ? (firstWeekday === 0 ? 6 : firstWeekday - 1) : firstWeekday;
    const firstStr = `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const gridStart = addDays(firstStr, -leadOffset);
    return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  }, [anchorDate, weekStartsOn]);

  if (!workspace) return null;

  const openCreateAt = (targetDate: string, targetHour?: number) => {
    setEditingEvent(null);
    setTitle('');
    setDescription('');
    setDate(targetDate);
    const sTime = targetHour !== undefined ? `${String(targetHour).padStart(2, '0')}:00` : '09:00';
    const eTime = targetHour !== undefined ? `${String(Math.min(23, targetHour + 1)).padStart(2, '0')}:00` : '10:00';
    setStartTime(sTime);
    setEndTime(eTime);
    setCategory('work');
    setLinkedTaskId('');
    setReminderMinutes(workspace.profile.settings.eventReminderMinutes || 15);
    setLocation('');
    setModalOpen(true);
  };

  const openEditModal = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setTitle(ev.title);
    setDescription(ev.description);
    setDate(ev.date);
    setStartTime(ev.startTime);
    setEndTime(ev.endTime);
    setCategory(ev.category);
    setLinkedTaskId(ev.linkedTaskId || '');
    setReminderMinutes(ev.reminderMinutes);
    setLocation(ev.location || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      pushToast('Giờ kết thúc phải sau giờ bắt đầu.', 'error');
      return;
    }
    const payload = {
      title: title.trim(),
      description: description.trim(),
      date,
      startTime,
      endTime,
      category,
      linkedTaskId: linkedTaskId || undefined,
      reminderMinutes,
      location: location.trim() || undefined,
    };
    if (editingEvent) {
      await editEvent(editingEvent.id, payload);
      pushToast('Đã cập nhật sự kiện.', 'success');
    } else {
      await addEvent(payload);
    }
    setModalOpen(false);
  };

  const handleDropToSlot = async (targetDate: string, targetHour?: number) => {
    if (!dragEventId) return;
    const ev = workspace.events.find((item) => item.id === dragEventId);
    setDragEventId(null);
    if (!ev) return;

    const duration = Math.max(30, timeToMinutes(ev.endTime) - timeToMinutes(ev.startTime));
    const nextStart =
      targetHour !== undefined ? `${String(targetHour).padStart(2, '0')}:00` : ev.startTime;
    const nextEnd =
      targetHour !== undefined ? minutesToTime(targetHour * 60 + duration) : ev.endTime;

    await editEvent(ev.id, {
      date: targetDate,
      startTime: nextStart,
      endTime: nextEnd,
    });
    pushToast(`Đã chuyển "${ev.title}" sang ${formatShortDate(targetDate)} lúc ${nextStart}.`, 'info');
  };

  const shiftAnchor = (dir: -1 | 1) => {
    if (viewMode === 'day') setAnchorDate(addDays(anchorDate, dir));
    else if (viewMode === 'week') setAnchorDate(addDays(anchorDate, dir * 7));
    else {
      const d = new Date(`${anchorDate}T00:00:00`);
      d.setMonth(d.getMonth() + dir);
      setAnchorDate(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      );
    }
  };

  const weekdayHeaders =
    weekStartsOn === 'monday'
      ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
      : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftAnchor(-1)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Khoảng trước"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(todayStr)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => shiftAnchor(1)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Khoảng tiếp theo"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h2 className="text-sm sm:text-base font-semibold">
            {viewMode === 'day'
              ? formatVietnameseDate(anchorDate)
              : viewMode === 'week'
              ? `${formatShortDate(weekDates[0])} – ${formatShortDate(weekDates[6])}`
              : `Tháng ${anchorDate.slice(5, 7)}/${anchorDate.slice(0, 4)}`}
          </h2>
        </div>

        <div className="flex items-center gap-3">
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
                onClick={() => setViewMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => openCreateAt(anchorDate)}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo sự kiện</span>
          </button>
        </div>
      </div>

      {/* Conflict Alert */}
      {conflictIds.size > 0 && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Phát hiện {conflictIds.size} sự kiện đang bị trùng khung giờ. Bạn có thể kéo thả sự kiện sang ô giờ trống để điều chỉnh lịch.
          </span>
        </div>
      )}

      {/* Day / Week Hourly Grid */}
      {(viewMode === 'day' || viewMode === 'week') && (
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
          <div className={viewMode === 'week' ? 'min-w-[820px]' : 'w-full'}>
            {/* Column Headers */}
            <div
              className={`grid border-b border-slate-200 dark:border-slate-800 ${
                viewMode === 'week' ? 'grid-cols-[72px_repeat(7,1fr)]' : 'grid-cols-[72px_1fr]'
              }`}
            >
              <div className="p-3 text-xs text-slate-400 text-center">Giờ</div>
              {(viewMode === 'week' ? weekDates : [anchorDate]).map((d) => {
                const isToday = d === todayStr;
                const dayObj = new Date(`${d}T00:00:00`);
                const label = dayObj.toLocaleDateString('vi-VN', { weekday: 'short' });
                return (
                  <div
                    key={d}
                    className={`p-3 text-center border-l border-slate-200 dark:border-slate-800 ${
                      isToday ? 'bg-indigo-50/70 dark:bg-indigo-500/10' : ''
                    }`}
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                    <p
                      className={`text-sm font-semibold tabular-nums mt-0.5 ${
                        isToday ? 'text-indigo-600 dark:text-indigo-400' : ''
                      }`}
                    >
                      {formatShortDate(d)}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Hourly Rows */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {HOURS.map((hour) => {
                const cols = viewMode === 'week' ? weekDates : [anchorDate];
                return (
                  <div
                    key={hour}
                    className={`grid min-h-[56px] ${
                      viewMode === 'week' ? 'grid-cols-[72px_repeat(7,1fr)]' : 'grid-cols-[72px_1fr]'
                    }`}
                  >
                    <div className="px-2 py-2 text-xs font-mono tabular-nums text-slate-400 text-right pr-3">
                      {String(hour).padStart(2, '0')}:00
                    </div>
                    {cols.map((colDate) => {
                      const slotEvents = workspace.events.filter((ev) => {
                        if (ev.date !== colDate) return false;
                        const startH = Math.floor(timeToMinutes(ev.startTime) / 60);
                        return startH === hour;
                      });
                      const slotTasks = workspace.tasks.filter((t) => {
                        if (t.dueDate !== colDate || !t.dueTime || t.status === 'done') return false;
                        const h = Number(t.dueTime.split(':')[0]);
                        return h === hour;
                      });

                      return (
                        <div
                          key={`${colDate}-${hour}`}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => handleDropToSlot(colDate, hour)}
                          onClick={() => openCreateAt(colDate, hour)}
                          className="border-l border-slate-200 dark:border-slate-800 p-1 space-y-1 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors cursor-pointer"
                        >
                          {slotEvents.map((ev) => {
                            const hasConflict = conflictIds.has(ev.id);
                            return (
                              <div
                                key={ev.id}
                                draggable
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  setDragEventId(ev.id);
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditModal(ev);
                                }}
                                style={{
                                  borderColor: hasConflict ? '#DC2626' : CATEGORY_COLORS[ev.category],
                                }}
                                className={`p-2 rounded-lg border text-xs bg-white dark:bg-slate-900 shadow-xs cursor-grab active:cursor-grabbing ${
                                  hasConflict ? 'ring-1 ring-red-500/40' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold truncate text-slate-900 dark:text-slate-100">
                                    {ev.title}
                                  </span>
                                  {hasConflict && (
                                    <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 flex items-center gap-1">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>
                                    {ev.startTime}–{ev.endTime}
                                  </span>
                                  {hasConflict && <span className="text-red-600 font-medium">· Trùng lịch</span>}
                                </div>
                              </div>
                            );
                          })}

                          {slotTasks.map((t) => (
                            <div
                              key={t.id}
                              onClick={(e) => e.stopPropagation()}
                              className="px-2 py-1 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 truncate"
                            >
                              Hạn việc: {t.title} ({t.dueTime})
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Month View */}
      {viewMode === 'month' && (
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
            {weekdayHeaders.map((w) => (
              <div key={w} className="p-2.5 text-center text-xs font-medium text-slate-500">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
            {monthGridDates.map((d) => {
              const inCurrentMonth = d.slice(0, 7) === anchorDate.slice(0, 7);
              const isToday = d === todayStr;
              const dayEvents = workspace.events
                .filter((e) => e.date === d)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));

              return (
                <div
                  key={d}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropToSlot(d)}
                  onClick={() => openCreateAt(d)}
                  className={`min-h-[104px] p-2 space-y-1 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30 ${
                    !inCurrentMonth ? 'opacity-45 bg-slate-50/40 dark:bg-slate-900/20' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                        isToday ? 'bg-indigo-600 text-white' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {d.slice(8, 10)}
                    </span>
                  </div>
                  {dayEvents.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        setDragEventId(ev.id);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(ev);
                      }}
                      className={`px-1.5 py-1 rounded text-[11px] truncate border ${
                        conflictIds.has(ev.id)
                          ? 'border-red-400 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900'
                      }`}
                    >
                      <span className="font-mono mr-1">{ev.startTime}</span>
                      {ev.title}
                    </div>
                  ))}
                  {dayEvents.length > 3 && (
                    <p className="text-[10px] text-slate-400">+{dayEvents.length - 3} sự kiện</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Event Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="w-full max-w-lg bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">
                {editingEvent ? 'Chỉnh sửa sự kiện' : 'Tạo sự kiện & phân bổ thời gian'}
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
                  Tên sự kiện / Khối thời gian
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  placeholder="Ví dụ: Họp dự án hoặc Deep Work"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngày
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Bắt đầu
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Kết thúc
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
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
                    Nhắc trước
                  </label>
                  <select
                    value={reminderMinutes}
                    onChange={(e) => setReminderMinutes(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value={5}>5 phút</option>
                    <option value={10}>10 phút</option>
                    <option value={15}>15 phút</option>
                    <option value={30}>30 phút</option>
                    <option value={60}>60 phút</option>
                  </select>
                </div>
              </div>

              {workspace.tasks.filter((t) => t.status !== 'done').length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Gắn công việc (tùy chọn)
                  </label>
                  <select
                    value={linkedTaskId}
                    onChange={(e) => {
                      setLinkedTaskId(e.target.value);
                      const t = workspace.tasks.find((item) => item.id === e.target.value);
                      if (t && !title.trim()) {
                        setTitle(t.title);
                        setCategory(t.category);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">Không gắn công việc</option>
                    {workspace.tasks
                      .filter((t) => t.status !== 'done')
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.estimatedMinutes}p)
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Địa điểm / Link họp
                </label>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Phòng họp, Google Meet..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ghi chú
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                {editingEvent ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await removeEvent(editingEvent.id);
                      setModalOpen(false);
                    }}
                    className="px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa sự kiện</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{editingEvent ? 'Cập nhật' : 'Lưu lịch'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
