import type {
  CalendarEvent,
  Habit,
  JournalMood,
  RecurrenceType,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
  UserProfile,
} from '../types/timemaster.ts';

export function getTodayDateStr(timeZone?: string): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatVietnameseDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}`;
}

export function getGreetingByHour(hour: number): string {
  if (hour < 12) return 'Chào buổi sáng';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function minutesToTime(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDurationVi(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} giờ` : `${h}g ${m}p`;
}

export const CATEGORY_LABELS: Record<TaskCategory, string> = {
  work: 'Công việc',
  study: 'Học tập',
  health: 'Sức khỏe',
  personal: 'Cá nhân',
  leisure: 'Giải trí',
  rest: 'Nghỉ ngơi',
};

export const CATEGORY_COLORS: Record<TaskCategory, string> = {
  work: '#4F46E5',
  study: '#0284C7',
  health: '#16A34A',
  personal: '#D97706',
  leisure: '#9333EA',
  rest: '#64748B',
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Thấp',
  medium: 'Trung bình',
  high: 'Cao',
  urgent: 'Khẩn cấp',
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Chưa bắt đầu',
  in_progress: 'Đang thực hiện',
  done: 'Hoàn thành',
  overdue: 'Quá hạn',
};

export const RECURRENCE_LABELS: Record<RecurrenceType, string> = {
  none: 'Không lặp',
  daily: 'Hàng ngày',
  weekly: 'Hàng tuần',
  monthly: 'Hàng tháng',
};

export const MOOD_LABELS: Record<JournalMood, string> = {
  great: 'Rất tốt',
  good: 'Tốt',
  neutral: 'Bình thường',
  tired: 'Mệt mỏi',
  stressed: 'Căng thẳng',
};

export function calculateHabitStreak(habit: Habit, todayStr: string): number {
  const set = new Set(habit.completedDates);
  let streak = 0;
  let cursor = set.has(todayStr) ? todayStr : addDays(todayStr, -1);
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function detectEventConflicts(events: CalendarEvent[]): Set<string> {
  const conflictIds = new Set<string>();
  const byDate = new Map<string, CalendarEvent[]>();
  for (const ev of events) {
    const arr = byDate.get(ev.date) ?? [];
    arr.push(ev);
    byDate.set(ev.date, arr);
  }
  for (const dayEvents of byDate.values()) {
    for (let i = 0; i < dayEvents.length; i++) {
      for (let j = i + 1; j < dayEvents.length; j++) {
        const aStart = timeToMinutes(dayEvents[i].startTime);
        const aEnd = timeToMinutes(dayEvents[i].endTime);
        const bStart = timeToMinutes(dayEvents[j].startTime);
        const bEnd = timeToMinutes(dayEvents[j].endTime);
        if (aStart < bEnd && bStart < aEnd) {
          conflictIds.add(dayEvents[i].id);
          conflictIds.add(dayEvents[j].id);
        }
      }
    }
  }
  return conflictIds;
}

export interface ComputedNotification {
  id: string;
  type: 'overdue' | 'due_soon' | 'event' | 'habit' | 'break';
  title: string;
  description: string;
  timeLabel: string;
  targetView: 'tasks' | 'calendar' | 'habits' | 'pomodoro';
}

export function computeLiveNotifications(params: {
  profile: UserProfile;
  tasks: Task[];
  events: CalendarEvent[];
  habits: Habit[];
  todayFocusMinutes: number;
  todayStr: string;
  nowMinutes: number;
}): ComputedNotification[] {
  const { profile, tasks, events, habits, todayFocusMinutes, todayStr, nowMinutes } = params;
  const dismissed = new Set(profile.dismissedNotificationIds ?? []);
  const items: ComputedNotification[] = [];

  for (const t of tasks) {
    if (t.status === 'done') continue;
    if (t.status === 'overdue' || t.dueDate < todayStr) {
      const id = `overdue-${t.id}`;
      if (!dismissed.has(id)) {
        items.push({
          id,
          type: 'overdue',
          title: `Quá hạn: ${t.title}`,
          description: `Hạn chót ${formatShortDate(t.dueDate)}${t.dueTime ? ` lúc ${t.dueTime}` : ''}. Cần ưu tiên xử lý.`,
          timeLabel: 'Quá hạn',
          targetView: 'tasks',
        });
      }
    } else if (t.dueDate === todayStr && t.dueTime) {
      const dueM = timeToMinutes(t.dueTime);
      const diff = dueM - nowMinutes;
      if (diff > 0 && diff <= profile.settings.taskDueReminderMinutes) {
        const id = `duesoon-${t.id}-${todayStr}`;
        if (!dismissed.has(id)) {
          items.push({
            id,
            type: 'due_soon',
            title: `Sắp đến hạn: ${t.title}`,
            description: `Còn ${diff} phút nữa đến hạn (${t.dueTime}).`,
            timeLabel: `${diff} phút nữa`,
            targetView: 'tasks',
          });
        }
      }
    }
  }

  for (const ev of events) {
    if (ev.date !== todayStr) continue;
    const startM = timeToMinutes(ev.startTime);
    const diff = startM - nowMinutes;
    const lead = ev.reminderMinutes || profile.settings.eventReminderMinutes;
    if (diff >= 0 && diff <= Math.max(lead, 60)) {
      const id = `event-${ev.id}-${todayStr}`;
      if (!dismissed.has(id)) {
        items.push({
          id,
          type: 'event',
          title: `Lịch sắp tới: ${ev.title}`,
          description: `Bắt đầu lúc ${ev.startTime} – ${ev.endTime}${ev.location ? ` · ${ev.location}` : ''}.`,
          timeLabel: diff === 0 ? 'Ngay bây giờ' : `Sau ${diff} phút`,
          targetView: 'calendar',
        });
      }
    }
  }

  if (profile.settings.habitReminderEnabled) {
    for (const h of habits) {
      if (h.completedDates.includes(todayStr)) continue;
      const remM = timeToMinutes(h.reminderTime);
      if (nowMinutes >= remM) {
        const id = `habit-${h.id}-${todayStr}`;
        if (!dismissed.has(id)) {
          items.push({
            id,
            type: 'habit',
            title: `Nhắc thói quen: ${h.title}`,
            description: `Đã qua khung giờ nhắc (${h.reminderTime}). Đánh dấu hoàn thành để giữ chuỗi ngày.`,
            timeLabel: h.reminderTime,
            targetView: 'habits',
          });
        }
      }
    }
  }

  if (todayFocusMinutes >= profile.settings.breakReminderAfterMinutes) {
    const id = `break-${todayStr}-${Math.floor(todayFocusMinutes / profile.settings.breakReminderAfterMinutes)}`;
    if (!dismissed.has(id)) {
      items.push({
        id,
        type: 'break',
        title: 'Nhắc nghỉ ngơi sau thời gian tập trung dài',
        description: `Bạn đã tập trung ${todayFocusMinutes} phút hôm nay. Hãy đứng dậy vươn vai và uống nước trong 5-15 phút.`,
        timeLabel: 'Sức khỏe',
        targetView: 'pomodoro',
      });
    }
  }

  return items;
}
