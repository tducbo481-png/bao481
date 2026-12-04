export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'overdue';
export type TaskCategory = 'work' | 'study' | 'health' | 'personal' | 'leisure' | 'rest';
export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'monthly';

export interface SubTask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  startDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  dueTime?: string; // HH:mm
  estimatedMinutes: number;
  actualFocusMinutes: number;
  category: TaskCategory;
  priority: TaskPriority;
  status: TaskStatus;
  recurrence: RecurrenceType;
  checklist: SubTask[];
  sortOrder: number;
  goalId?: string;
  createdAt: string;
  completedAt?: string;
}

export interface CalendarEvent {
  id: string;
  userId: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  category: TaskCategory;
  linkedTaskId?: string;
  reminderMinutes: number; // e.g., 10, 15, 30
  location?: string;
  createdAt: string;
}

export interface Habit {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: TaskCategory;
  targetDaysPerWeek: number;
  reminderTime: string; // HH:mm
  completedDates: string[]; // YYYY-MM-DD[]
  createdAt: string;
}

export interface PomodoroSession {
  id: string;
  userId: string;
  taskId?: string;
  taskTitle?: string;
  mode: 'focus' | 'short_break' | 'long_break';
  durationMinutes: number;
  completedAt: string; // ISO
  date: string; // YYYY-MM-DD
}

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  description: string;
  horizon: 'short_term' | 'long_term';
  category: TaskCategory;
  startDate: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  progress: number; // 0-100
  milestones: GoalMilestone[];
  status: 'active' | 'completed';
  createdAt: string;
}

export type JournalMood = 'great' | 'good' | 'neutral' | 'tired' | 'stressed';

export interface JournalEntry {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  mood: JournalMood;
  doneToday: string;
  achievements: string;
  improvements: string;
  notes: string;
  updatedAt: string;
}

export interface UserSettings {
  theme: 'light' | 'dark';
  timezone: string;
  weekStartsOn: 'monday' | 'sunday';
  pomodoroFocusMinutes: number;
  pomodoroShortBreakMinutes: number;
  pomodoroLongBreakMinutes: number;
  taskDueReminderMinutes: number;
  eventReminderMinutes: number;
  habitReminderEnabled: boolean;
  breakReminderAfterMinutes: number;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  settings: UserSettings;
  dismissedNotificationIds: string[];
  createdAt: string;
}

export interface WorkspaceData {
  profile: UserProfile;
  tasks: Task[];
  events: CalendarEvent[];
  habits: Habit[];
  pomodoroSessions: PomodoroSession[];
  goals: Goal[];
  journals: JournalEntry[];
}

export interface AIPlanBlock {
  title: string;
  startTime: string;
  endTime: string;
  category: TaskCategory;
  reason: string;
  linkedTaskId?: string;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  suggestedPlan?: AIPlanBlock[];
}
