import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AIPlanBlock,
  CalendarEvent,
  Goal,
  Habit,
  JournalEntry,
  PomodoroSession,
  Task,
  UserProfile,
  WorkspaceData,
} from '../types/timemaster.ts';
import { computeLiveNotifications, getTodayDateStr, type ComputedNotification } from '../utils/timeUtils.ts';

export type NavSection =
  | 'dashboard'
  | 'tasks'
  | 'calendar'
  | 'habits'
  | 'pomodoro'
  | 'goals'
  | 'journal'
  | 'analytics'
  | 'ai'
  | 'settings';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface WorkspaceContextValue {
  token: string | null;
  workspace: WorkspaceData | null;
  loading: boolean;
  authError: string | null;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  focusedTaskForPomodoro: string | null;
  setFocusedTaskForPomodoro: (taskId: string | null) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  notifications: ComputedNotification[];
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, includeSampleData: boolean) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => void;
  refreshWorkspace: () => Promise<void>;
  updateProfile: (updates: Partial<Pick<UserProfile, 'name' | 'avatarUrl' | 'settings' | 'dismissedNotificationIds'>>) => Promise<void>;
  toggleTheme: () => Promise<void>;
  dismissNotification: (id: string) => Promise<void>;
  addTask: (input: Omit<Task, 'id' | 'userId' | 'createdAt' | 'actualFocusMinutes' | 'sortOrder'>) => Promise<Task>;
  editTask: (taskId: string, updates: Partial<Task>) => Promise<void>;
  removeTask: (taskId: string) => Promise<void>;
  reorderTaskList: (orderedIds: string[]) => Promise<void>;
  addEvent: (input: Omit<CalendarEvent, 'id' | 'userId' | 'createdAt'>) => Promise<CalendarEvent>;
  editEvent: (eventId: string, updates: Partial<CalendarEvent>) => Promise<void>;
  removeEvent: (eventId: string) => Promise<void>;
  addHabit: (input: Omit<Habit, 'id' | 'userId' | 'createdAt' | 'completedDates'>) => Promise<void>;
  editHabit: (habitId: string, updates: Partial<Habit>) => Promise<void>;
  toggleHabit: (habitId: string, date: string) => Promise<void>;
  removeHabit: (habitId: string) => Promise<void>;
  recordPomodoro: (input: Omit<PomodoroSession, 'id' | 'userId' | 'completedAt'>) => Promise<void>;
  addGoal: (input: Omit<Goal, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  editGoal: (goalId: string, updates: Partial<Goal>) => Promise<void>;
  removeGoal: (goalId: string) => Promise<void>;
  saveJournal: (input: Omit<JournalEntry, 'id' | 'userId' | 'updatedAt'>) => Promise<void>;
  removeJournal: (journalId: string) => Promise<void>;
  restoreBackup: (data: Partial<WorkspaceData>) => Promise<void>;
  sendAIChat: (message: string, history: { role: 'user' | 'assistant'; content: string }[]) => Promise<string>;
  generateAIDailyPlan: () => Promise<{ summary: string; overloadWarning: string; blocks: AIPlanBlock[] }>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [focusedTaskForPomodoro, setFocusedTaskForPomodoro] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [clockTick, setClockTick] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setClockTick(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const pushToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  // Apply Dark/Light class to <html>
  useEffect(() => {
    const theme = workspace?.profile.settings.theme ?? 'light';
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [workspace?.profile.settings.theme]);

  const apiFetch = useCallback(
    async <T,>(url: string, options?: RequestInit, overrideToken?: string): Promise<T> => {
      const authToken = overrideToken ?? token;
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          ...(options?.headers ?? {}),
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Đã có lỗi xảy ra khi kết nối máy chủ.');
      }
      return json as T;
    },
    [token]
  );

  const loadWorkspaceWithToken = useCallback(
    async (authToken: string) => {
      setLoading(true);
      try {
        const data = await apiFetch<WorkspaceData>('/api/workspace', undefined, authToken);
        setWorkspace(data);
      } finally {
        setLoading(false);
      }
    },
    [apiFetch]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      setAuthError(null);
      setLoading(true);
      try {
        const res = await apiFetch<{ token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setToken(res.token);
        await loadWorkspaceWithToken(res.token);
        pushToast('Đăng nhập thành công.', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Đăng nhập thất bại.';
        setAuthError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, loadWorkspaceWithToken, pushToast]
  );

  const register = useCallback(
    async (name: string, email: string, password: string, includeSampleData: boolean) => {
      setAuthError(null);
      setLoading(true);
      try {
        const res = await apiFetch<{ token: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, includeSampleData }),
        });
        setToken(res.token);
        await loadWorkspaceWithToken(res.token);
        pushToast('Tạo tài khoản thành công.', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Đăng ký thất bại.';
        setAuthError(msg);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, loadWorkspaceWithToken, pushToast]
  );

  const loginDemo = useCallback(async () => {
    setAuthError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/demo', { method: 'POST' });
      setToken(res.token);
      await loadWorkspaceWithToken(res.token);
      pushToast('Chào mừng bạn đến với TIME MASTER.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể mở tài khoản trải nghiệm.';
      setAuthError(msg);
    } finally {
      setLoading(false);
    }
  }, [apiFetch, loadWorkspaceWithToken, pushToast]);

  const logout = useCallback(() => {
    setToken(null);
    setWorkspace(null);
    setActiveNav('dashboard');
    document.documentElement.classList.remove('dark');
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!token) return;
    await loadWorkspaceWithToken(token);
  }, [loadWorkspaceWithToken, token]);

  const updateProfile = useCallback(
    async (updates: Partial<Pick<UserProfile, 'name' | 'avatarUrl' | 'settings' | 'dismissedNotificationIds'>>) => {
      const updated = await apiFetch<UserProfile>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setWorkspace((prev) => (prev ? { ...prev, profile: updated } : prev));
    },
    [apiFetch]
  );

  const toggleTheme = useCallback(async () => {
    if (!workspace) return;
    const nextTheme = workspace.profile.settings.theme === 'dark' ? 'light' : 'dark';
    await updateProfile({
      settings: { ...workspace.profile.settings, theme: nextTheme },
    });
  }, [updateProfile, workspace]);

  const dismissNotification = useCallback(
    async (id: string) => {
      if (!workspace) return;
      const next = Array.from(new Set([...(workspace.profile.dismissedNotificationIds ?? []), id]));
      await updateProfile({ dismissedNotificationIds: next });
    },
    [updateProfile, workspace]
  );

  // Tasks
  const addTask = useCallback(
    async (input: Omit<Task, 'id' | 'userId' | 'createdAt' | 'actualFocusMinutes' | 'sortOrder'>) => {
      const created = await apiFetch<Task>('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setWorkspace((prev) => (prev ? { ...prev, tasks: [...prev.tasks, created] } : prev));
      pushToast('Đã thêm công việc mới.', 'success');
      return created;
    },
    [apiFetch, pushToast]
  );

  const editTask = useCallback(
    async (taskId: string, updates: Partial<Task>) => {
      const res = await apiFetch<{ task: Task; nextRecurringTask?: Task }>(`/api/tasks/${taskId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setWorkspace((prev) => {
        if (!prev) return prev;
        const mapped = prev.tasks.map((t) => (t.id === taskId ? res.task : t));
        if (res.nextRecurringTask) mapped.push(res.nextRecurringTask);
        return { ...prev, tasks: mapped };
      });
      if (res.nextRecurringTask) {
        pushToast('Đã hoàn thành và tự động tạo lịch lặp tiếp theo.', 'success');
      }
    },
    [apiFetch, pushToast]
  );

  const removeTask = useCallback(
    async (taskId: string) => {
      await apiFetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
      setWorkspace((prev) => (prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) } : prev));
      pushToast('Đã xóa công việc.', 'info');
    },
    [apiFetch, pushToast]
  );

  const reorderTaskList = useCallback(
    async (orderedIds: string[]) => {
      const updatedTasks = await apiFetch<Task[]>('/api/tasks/reorder', {
        method: 'PUT',
        body: JSON.stringify({ orderedIds }),
      });
      setWorkspace((prev) => (prev ? { ...prev, tasks: updatedTasks } : prev));
    },
    [apiFetch]
  );

  // Events
  const addEvent = useCallback(
    async (input: Omit<CalendarEvent, 'id' | 'userId' | 'createdAt'>) => {
      const created = await apiFetch<CalendarEvent>('/api/events', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setWorkspace((prev) => (prev ? { ...prev, events: [...prev.events, created] } : prev));
      pushToast('Đã thêm sự kiện vào lịch.', 'success');
      return created;
    },
    [apiFetch, pushToast]
  );

  const editEvent = useCallback(
    async (eventId: string, updates: Partial<CalendarEvent>) => {
      const updated = await apiFetch<CalendarEvent>(`/api/events/${eventId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, events: prev.events.map((e) => (e.id === eventId ? updated : e)) } : prev
      );
    },
    [apiFetch]
  );

  const removeEvent = useCallback(
    async (eventId: string) => {
      await apiFetch(`/api/events/${eventId}`, { method: 'DELETE' });
      setWorkspace((prev) => (prev ? { ...prev, events: prev.events.filter((e) => e.id !== eventId) } : prev));
      pushToast('Đã xóa sự kiện.', 'info');
    },
    [apiFetch, pushToast]
  );

  // Habits
  const addHabit = useCallback(
    async (input: Omit<Habit, 'id' | 'userId' | 'createdAt' | 'completedDates'>) => {
      const created = await apiFetch<Habit>('/api/habits', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setWorkspace((prev) => (prev ? { ...prev, habits: [...prev.habits, created] } : prev));
      pushToast('Đã tạo thói quen mới.', 'success');
    },
    [apiFetch, pushToast]
  );

  const editHabit = useCallback(
    async (habitId: string, updates: Partial<Habit>) => {
      const updated = await apiFetch<Habit>(`/api/habits/${habitId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, habits: prev.habits.map((h) => (h.id === habitId ? updated : h)) } : prev
      );
    },
    [apiFetch]
  );

  const toggleHabit = useCallback(
    async (habitId: string, date: string) => {
      const updated = await apiFetch<Habit>(`/api/habits/${habitId}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ date }),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, habits: prev.habits.map((h) => (h.id === habitId ? updated : h)) } : prev
      );
    },
    [apiFetch]
  );

  const removeHabit = useCallback(
    async (habitId: string) => {
      await apiFetch(`/api/habits/${habitId}`, { method: 'DELETE' });
      setWorkspace((prev) => (prev ? { ...prev, habits: prev.habits.filter((h) => h.id !== habitId) } : prev));
      pushToast('Đã xóa thói quen.', 'info');
    },
    [apiFetch, pushToast]
  );

  // Pomodoro
  const recordPomodoro = useCallback(
    async (input: Omit<PomodoroSession, 'id' | 'userId' | 'completedAt'>) => {
      const res = await apiFetch<{ session: PomodoroSession; updatedTask?: Task }>('/api/pomodoro', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setWorkspace((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          pomodoroSessions: [...prev.pomodoroSessions, res.session],
          tasks: res.updatedTask
            ? prev.tasks.map((t) => (t.id === res.updatedTask!.id ? res.updatedTask! : t))
            : prev.tasks,
        };
      });
      pushToast(
        input.mode === 'focus'
          ? `Đã ghi nhận ${input.durationMinutes} phút tập trung.`
          : 'Đã hoàn thành phiên nghỉ ngơi.',
        'success'
      );
    },
    [apiFetch, pushToast]
  );

  // Goals
  const addGoal = useCallback(
    async (input: Omit<Goal, 'id' | 'userId' | 'createdAt'>) => {
      const created = await apiFetch<Goal>('/api/goals', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setWorkspace((prev) => (prev ? { ...prev, goals: [...prev.goals, created] } : prev));
      pushToast('Đã tạo mục tiêu mới.', 'success');
    },
    [apiFetch, pushToast]
  );

  const editGoal = useCallback(
    async (goalId: string, updates: Partial<Goal>) => {
      const updated = await apiFetch<Goal>(`/api/goals/${goalId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setWorkspace((prev) =>
        prev ? { ...prev, goals: prev.goals.map((g) => (g.id === goalId ? updated : g)) } : prev
      );
    },
    [apiFetch]
  );

  const removeGoal = useCallback(
    async (goalId: string) => {
      await apiFetch(`/api/goals/${goalId}`, { method: 'DELETE' });
      setWorkspace((prev) => (prev ? { ...prev, goals: prev.goals.filter((g) => g.id !== goalId) } : prev));
      pushToast('Đã xóa mục tiêu.', 'info');
    },
    [apiFetch, pushToast]
  );

  // Journals
  const saveJournal = useCallback(
    async (input: Omit<JournalEntry, 'id' | 'userId' | 'updatedAt'>) => {
      const saved = await apiFetch<JournalEntry>('/api/journals', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setWorkspace((prev) => {
        if (!prev) return prev;
        const exists = prev.journals.some((j) => j.id === saved.id || j.date === saved.date);
        const journals = exists
          ? prev.journals.map((j) => (j.date === saved.date ? saved : j))
          : [...prev.journals, saved];
        return { ...prev, journals };
      });
      pushToast('Đã lưu nhật ký cá nhân.', 'success');
    },
    [apiFetch, pushToast]
  );

  const removeJournal = useCallback(
    async (journalId: string) => {
      await apiFetch(`/api/journals/${journalId}`, { method: 'DELETE' });
      setWorkspace((prev) =>
        prev ? { ...prev, journals: prev.journals.filter((j) => j.id !== journalId) } : prev
      );
      pushToast('Đã xóa trang nhật ký.', 'info');
    },
    [apiFetch, pushToast]
  );

  const restoreBackup = useCallback(
    async (data: Partial<WorkspaceData>) => {
      const restored = await apiFetch<WorkspaceData>('/api/data/restore', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setWorkspace(restored);
      pushToast('Khôi phục dữ liệu thành công.', 'success');
    },
    [apiFetch, pushToast]
  );

  const sendAIChat = useCallback(
    async (message: string, history: { role: 'user' | 'assistant'; content: string }[]) => {
      const res = await apiFetch<{ reply: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      });
      return res.reply;
    },
    [apiFetch]
  );

  const generateAIDailyPlan = useCallback(async () => {
    return apiFetch<{ summary: string; overloadWarning: string; blocks: AIPlanBlock[] }>('/api/ai/daily-plan', {
      method: 'POST',
    });
  }, [apiFetch]);

  const notifications = useMemo(() => {
    if (!workspace) return [];
    const now = new Date(clockTick);
    const todayStr = getTodayDateStr(workspace.profile.settings.timezone);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const todayFocusMinutes = workspace.pomodoroSessions
      .filter((s) => s.mode === 'focus' && s.date === todayStr)
      .reduce((sum, s) => sum + s.durationMinutes, 0);

    return computeLiveNotifications({
      profile: workspace.profile,
      tasks: workspace.tasks,
      events: workspace.events,
      habits: workspace.habits,
      todayFocusMinutes,
      todayStr,
      nowMinutes,
    });
  }, [clockTick, workspace]);

  return (
    <WorkspaceContext.Provider
      value={{
        token,
        workspace,
        loading,
        authError,
        activeNav,
        setActiveNav,
        focusedTaskForPomodoro,
        setFocusedTaskForPomodoro,
        globalSearch,
        setGlobalSearch,
        notifications,
        toasts,
        pushToast,
        login,
        register,
        loginDemo,
        logout,
        refreshWorkspace,
        updateProfile,
        toggleTheme,
        dismissNotification,
        addTask,
        editTask,
        removeTask,
        reorderTaskList,
        addEvent,
        editEvent,
        removeEvent,
        addHabit,
        editHabit,
        toggleHabit,
        removeHabit,
        recordPomodoro,
        addGoal,
        editGoal,
        removeGoal,
        saveJournal,
        removeJournal,
        restoreBackup,
        sendAIChat,
        generateAIDailyPlan,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
