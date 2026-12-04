import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  CalendarEvent,
  Goal,
  Habit,
  JournalEntry,
  PomodoroSession,
  Task,
  UserProfile,
  WorkspaceData,
} from '../types/timemaster.ts';
import { createSeedWorkspaceForUser, defaultUserSettings } from './seed.ts';

interface StoredUserRecord extends UserProfile {
  passwordHash: string;
}

interface StoreDatabase {
  users: StoredUserRecord[];
  tasks: Task[];
  events: CalendarEvent[];
  habits: Habit[];
  pomodoroSessions: PomodoroSession[];
  goals: Goal[];
  journals: JournalEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'timemaster-store.json');

// Session signing key from env or ephemeral in-memory randomBytes fallback
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const EMPTY_DB: StoreDatabase = {
  users: [],
  tasks: [],
  events: [],
  habits: [],
  pomodoroSessions: [],
  goals: [],
  journals: [],
};

let dbCache: StoreDatabase | null = null;

function ensureStoreLoaded(): StoreDatabase {
  if (dbCache) return dbCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      dbCache = structuredClone(EMPTY_DB);
      persistStore(dbCache);
      return dbCache;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
    dbCache = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      pomodoroSessions: Array.isArray(parsed.pomodoroSessions) ? parsed.pomodoroSessions : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      journals: Array.isArray(parsed.journals) ? parsed.journals : [],
    };
    return dbCache;
  } catch (err) {
    console.error('Failed to load store, initializing clean store:', err);
    dbCache = structuredClone(EMPTY_DB);
    return dbCache;
  }
}

function persistStore(db: StoreDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signAuthToken(userId: string): string {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAuthToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}

function toPublicProfile(user: StoredUserRecord): UserProfile {
  const { passwordHash: _ignored, ...profile } = user;
  return profile;
}

export function registerUser(params: {
  email: string;
  password: string;
  name: string;
  includeSampleData?: boolean;
}): { token: string; profile: UserProfile } {
  const db = ensureStoreLoaded();
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (existing) {
    throw new Error('EMAIL_EXISTS');
  }
  const userId = crypto.randomUUID();
  const passwordHash = hashPassword(params.password);

  if (params.includeSampleData !== false) {
    const seeded = createSeedWorkspaceForUser(userId, params.name.trim(), normalizedEmail);
    db.users.push({ ...seeded.profile, passwordHash });
    db.tasks.push(...seeded.tasks);
    db.events.push(...seeded.events);
    db.habits.push(...seeded.habits);
    db.pomodoroSessions.push(...seeded.pomodoroSessions);
    db.goals.push(...seeded.goals);
    db.journals.push(...seeded.journals);
  } else {
    const profile: UserProfile = {
      id: userId,
      email: normalizedEmail,
      name: params.name.trim(),
      avatarUrl: '/src/assets/images/avatar_timemaster_user_1796354162518.jpg',
      settings: defaultUserSettings(),
      dismissedNotificationIds: [],
      createdAt: new Date().toISOString(),
    };
    db.users.push({ ...profile, passwordHash });
  }
  persistStore(db);
  const createdUser = db.users.find((u) => u.id === userId)!;
  return { token: signAuthToken(userId), profile: toPublicProfile(createdUser) };
}

export function loginUser(email: string, password: string): { token: string; profile: UserProfile } {
  const db = ensureStoreLoaded();
  const normalizedEmail = email.trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    throw new Error('INVALID_CREDENTIALS');
  }
  return { token: signAuthToken(user.id), profile: toPublicProfile(user) };
}

export function getOrCreateDemoAccount(): { token: string; profile: UserProfile } {
  const db = ensureStoreLoaded();
  const demoEmail = 'minhanh@timemaster.vn';
  let demoUser = db.users.find((u) => u.email.toLowerCase() === demoEmail);
  if (!demoUser) {
    const userId = crypto.randomUUID();
    const seeded = createSeedWorkspaceForUser(userId, 'Minh Anh', demoEmail);
    const randomPass = crypto.randomBytes(16).toString('hex');
    demoUser = { ...seeded.profile, passwordHash: hashPassword(randomPass) };
    db.users.push(demoUser);
    db.tasks.push(...seeded.tasks);
    db.events.push(...seeded.events);
    db.habits.push(...seeded.habits);
    db.pomodoroSessions.push(...seeded.pomodoroSessions);
    db.goals.push(...seeded.goals);
    db.journals.push(...seeded.journals);
    persistStore(db);
  }
  return { token: signAuthToken(demoUser.id), profile: toPublicProfile(demoUser) };
}

export function getUserWorkspace(userId: string): WorkspaceData | null {
  const db = ensureStoreLoaded();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return null;

  const todayStr = new Date().toISOString().slice(0, 10);
  let mutated = false;
  const userTasks = db.tasks
    .filter((t) => t.userId === userId)
    .map((t) => {
      if (t.status !== 'done' && t.status !== 'overdue' && t.dueDate < todayStr) {
        mutated = true;
        return { ...t, status: 'overdue' as const };
      }
      return t;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (mutated) {
    db.tasks = db.tasks.map((t) => {
      const updated = userTasks.find((ut) => ut.id === t.id);
      return updated ?? t;
    });
    persistStore(db);
  }

  return {
    profile: toPublicProfile(user),
    tasks: userTasks,
    events: db.events.filter((e) => e.userId === userId),
    habits: db.habits.filter((h) => h.userId === userId),
    pomodoroSessions: db.pomodoroSessions.filter((p) => p.userId === userId),
    goals: db.goals.filter((g) => g.userId === userId),
    journals: db.journals.filter((j) => j.userId === userId),
  };
}

export function updateUserProfile(
  userId: string,
  updates: Partial<Pick<UserProfile, 'name' | 'avatarUrl' | 'settings' | 'dismissedNotificationIds'>>
): UserProfile | null {
  const db = ensureStoreLoaded();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  const current = db.users[idx];
  const updated: StoredUserRecord = {
    ...current,
    name: typeof updates.name === 'string' && updates.name.trim() ? updates.name.trim().slice(0, 80) : current.name,
    avatarUrl: typeof updates.avatarUrl === 'string' ? updates.avatarUrl : current.avatarUrl,
    settings: updates.settings ? { ...current.settings, ...updates.settings } : current.settings,
    dismissedNotificationIds: Array.isArray(updates.dismissedNotificationIds)
      ? updates.dismissedNotificationIds.slice(0, 200)
      : current.dismissedNotificationIds,
  };
  db.users[idx] = updated;
  persistStore(db);
  return toPublicProfile(updated);
}

// --- Tasks CRUD ---
export function createTask(userId: string, input: Omit<Task, 'id' | 'userId' | 'createdAt' | 'actualFocusMinutes' | 'sortOrder'>): Task {
  const db = ensureStoreLoaded();
  const userTasks = db.tasks.filter((t) => t.userId === userId);
  const maxOrder = userTasks.reduce((max, t) => Math.max(max, t.sortOrder), -1);
  const task: Task = {
    ...input,
    id: crypto.randomUUID(),
    userId,
    actualFocusMinutes: 0,
    sortOrder: maxOrder + 1,
    createdAt: new Date().toISOString(),
  };
  db.tasks.push(task);
  persistStore(db);
  return task;
}

function advanceDateByRecurrence(dateStr: string, recurrence: Task['recurrence']): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  if (recurrence === 'daily') d.setDate(d.getDate() + 1);
  else if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
  else if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function updateTask(userId: string, taskId: string, updates: Partial<Task>): { task: Task; nextRecurringTask?: Task } | null {
  const db = ensureStoreLoaded();
  const idx = db.tasks.findIndex((t) => t.id === taskId && t.userId === userId);
  if (idx === -1) return null;
  const prev = db.tasks[idx];
  const nextStatus = updates.status ?? prev.status;
  const completedAt = nextStatus === 'done' && prev.status !== 'done' ? new Date().toISOString() : nextStatus !== 'done' ? undefined : prev.completedAt;

  const updated: Task = {
    ...prev,
    ...updates,
    id: prev.id,
    userId: prev.userId,
    completedAt,
  };
  db.tasks[idx] = updated;

  let nextRecurringTask: Task | undefined;
  if (nextStatus === 'done' && prev.status !== 'done' && updated.recurrence !== 'none') {
    const nextDue = advanceDateByRecurrence(updated.dueDate, updated.recurrence);
    const nextStart = advanceDateByRecurrence(updated.startDate, updated.recurrence);
    nextRecurringTask = {
      ...updated,
      id: crypto.randomUUID(),
      startDate: nextStart,
      dueDate: nextDue,
      status: 'todo',
      actualFocusMinutes: 0,
      completedAt: undefined,
      checklist: updated.checklist.map((c) => ({ ...c, id: crypto.randomUUID(), completed: false })),
      sortOrder: updated.sortOrder + 1,
      createdAt: new Date().toISOString(),
    };
    db.tasks.push(nextRecurringTask);
  }

  persistStore(db);
  return { task: updated, nextRecurringTask };
}

export function deleteTask(userId: string, taskId: string): boolean {
  const db = ensureStoreLoaded();
  const before = db.tasks.length;
  db.tasks = db.tasks.filter((t) => !(t.id === taskId && t.userId === userId));
  if (db.tasks.length === before) return false;
  persistStore(db);
  return true;
}

export function reorderTasks(userId: string, orderedIds: string[]): Task[] {
  const db = ensureStoreLoaded();
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
  db.tasks = db.tasks.map((t) => {
    if (t.userId !== userId) return t;
    const newOrder = orderMap.get(t.id);
    return newOrder !== undefined ? { ...t, sortOrder: newOrder } : t;
  });
  persistStore(db);
  return db.tasks.filter((t) => t.userId === userId).sort((a, b) => a.sortOrder - b.sortOrder);
}

// --- Calendar Events CRUD ---
export function createEvent(userId: string, input: Omit<CalendarEvent, 'id' | 'userId' | 'createdAt'>): CalendarEvent {
  const db = ensureStoreLoaded();
  const evt: CalendarEvent = {
    ...input,
    id: crypto.randomUUID(),
    userId,
    createdAt: new Date().toISOString(),
  };
  db.events.push(evt);
  persistStore(db);
  return evt;
}

export function updateEvent(userId: string, eventId: string, updates: Partial<CalendarEvent>): CalendarEvent | null {
  const db = ensureStoreLoaded();
  const idx = db.events.findIndex((e) => e.id === eventId && e.userId === userId);
  if (idx === -1) return null;
  db.events[idx] = { ...db.events[idx], ...updates, id: eventId, userId };
  persistStore(db);
  return db.events[idx];
}

export function deleteEvent(userId: string, eventId: string): boolean {
  const db = ensureStoreLoaded();
  const before = db.events.length;
  db.events = db.events.filter((e) => !(e.id === eventId && e.userId === userId));
  if (db.events.length === before) return false;
  persistStore(db);
  return true;
}

// --- Habits CRUD ---
export function createHabit(userId: string, input: Omit<Habit, 'id' | 'userId' | 'createdAt' | 'completedDates'>): Habit {
  const db = ensureStoreLoaded();
  const habit: Habit = {
    ...input,
    id: crypto.randomUUID(),
    userId,
    completedDates: [],
    createdAt: new Date().toISOString(),
  };
  db.habits.push(habit);
  persistStore(db);
  return habit;
}

export function updateHabit(userId: string, habitId: string, updates: Partial<Habit>): Habit | null {
  const db = ensureStoreLoaded();
  const idx = db.habits.findIndex((h) => h.id === habitId && h.userId === userId);
  if (idx === -1) return null;
  db.habits[idx] = { ...db.habits[idx], ...updates, id: habitId, userId };
  persistStore(db);
  return db.habits[idx];
}

export function toggleHabitDate(userId: string, habitId: string, date: string): Habit | null {
  const db = ensureStoreLoaded();
  const idx = db.habits.findIndex((h) => h.id === habitId && h.userId === userId);
  if (idx === -1) return null;
  const habit = db.habits[idx];
  const exists = habit.completedDates.includes(date);
  const completedDates = exists
    ? habit.completedDates.filter((d) => d !== date)
    : [...habit.completedDates, date].sort();
  db.habits[idx] = { ...habit, completedDates };
  persistStore(db);
  return db.habits[idx];
}

export function deleteHabit(userId: string, habitId: string): boolean {
  const db = ensureStoreLoaded();
  const before = db.habits.length;
  db.habits = db.habits.filter((h) => !(h.id === habitId && h.userId === userId));
  if (db.habits.length === before) return false;
  persistStore(db);
  return true;
}

// --- Pomodoro Sessions ---
export function logPomodoroSession(
  userId: string,
  input: Omit<PomodoroSession, 'id' | 'userId' | 'completedAt'>
): { session: PomodoroSession; updatedTask?: Task } {
  const db = ensureStoreLoaded();
  const session: PomodoroSession = {
    ...input,
    id: crypto.randomUUID(),
    userId,
    completedAt: new Date().toISOString(),
  };
  db.pomodoroSessions.push(session);

  let updatedTask: Task | undefined;
  if (input.mode === 'focus' && input.taskId) {
    const taskIdx = db.tasks.findIndex((t) => t.id === input.taskId && t.userId === userId);
    if (taskIdx !== -1) {
      db.tasks[taskIdx] = {
        ...db.tasks[taskIdx],
        actualFocusMinutes: (db.tasks[taskIdx].actualFocusMinutes || 0) + input.durationMinutes,
      };
      updatedTask = db.tasks[taskIdx];
    }
  }
  persistStore(db);
  return { session, updatedTask };
}

// --- Goals CRUD ---
export function createGoal(userId: string, input: Omit<Goal, 'id' | 'userId' | 'createdAt'>): Goal {
  const db = ensureStoreLoaded();
  const goal: Goal = {
    ...input,
    id: crypto.randomUUID(),
    userId,
    createdAt: new Date().toISOString(),
  };
  db.goals.push(goal);
  persistStore(db);
  return goal;
}

export function updateGoal(userId: string, goalId: string, updates: Partial<Goal>): Goal | null {
  const db = ensureStoreLoaded();
  const idx = db.goals.findIndex((g) => g.id === goalId && g.userId === userId);
  if (idx === -1) return null;
  db.goals[idx] = { ...db.goals[idx], ...updates, id: goalId, userId };
  persistStore(db);
  return db.goals[idx];
}

export function deleteGoal(userId: string, goalId: string): boolean {
  const db = ensureStoreLoaded();
  const before = db.goals.length;
  db.goals = db.goals.filter((g) => !(g.id === goalId && g.userId === userId));
  if (db.goals.length === before) return false;
  persistStore(db);
  return true;
}

// --- Journals ---
export function upsertJournal(
  userId: string,
  input: Omit<JournalEntry, 'id' | 'userId' | 'updatedAt'>
): JournalEntry {
  const db = ensureStoreLoaded();
  const idx = db.journals.findIndex((j) => j.userId === userId && j.date === input.date);
  const nowIso = new Date().toISOString();
  if (idx !== -1) {
    db.journals[idx] = { ...db.journals[idx], ...input, updatedAt: nowIso };
    persistStore(db);
    return db.journals[idx];
  }
  const entry: JournalEntry = {
    ...input,
    id: crypto.randomUUID(),
    userId,
    updatedAt: nowIso,
  };
  db.journals.push(entry);
  persistStore(db);
  return entry;
}

export function deleteJournal(userId: string, journalId: string): boolean {
  const db = ensureStoreLoaded();
  const before = db.journals.length;
  db.journals = db.journals.filter((j) => !(j.id === journalId && j.userId === userId));
  if (db.journals.length === before) return false;
  persistStore(db);
  return true;
}

// --- Backup Restore ---
export function restoreUserWorkspace(
  userId: string,
  payload: Partial<WorkspaceData>
): WorkspaceData | null {
  const db = ensureStoreLoaded();
  const userIdx = db.users.findIndex((u) => u.id === userId);
  if (userIdx === -1) return null;

  if (payload.profile?.settings) {
    db.users[userIdx].settings = { ...db.users[userIdx].settings, ...payload.profile.settings };
  }

  db.tasks = db.tasks.filter((t) => t.userId !== userId);
  db.events = db.events.filter((e) => e.userId !== userId);
  db.habits = db.habits.filter((h) => h.userId !== userId);
  db.pomodoroSessions = db.pomodoroSessions.filter((p) => p.userId !== userId);
  db.goals = db.goals.filter((g) => g.userId !== userId);
  db.journals = db.journals.filter((j) => j.userId !== userId);

  if (Array.isArray(payload.tasks)) {
    db.tasks.push(...payload.tasks.map((t) => ({ ...t, id: t.id || crypto.randomUUID(), userId })));
  }
  if (Array.isArray(payload.events)) {
    db.events.push(...payload.events.map((e) => ({ ...e, id: e.id || crypto.randomUUID(), userId })));
  }
  if (Array.isArray(payload.habits)) {
    db.habits.push(...payload.habits.map((h) => ({ ...h, id: h.id || crypto.randomUUID(), userId })));
  }
  if (Array.isArray(payload.pomodoroSessions)) {
    db.pomodoroSessions.push(
      ...payload.pomodoroSessions.map((p) => ({ ...p, id: p.id || crypto.randomUUID(), userId }))
    );
  }
  if (Array.isArray(payload.goals)) {
    db.goals.push(...payload.goals.map((g) => ({ ...g, id: g.id || crypto.randomUUID(), userId })));
  }
  if (Array.isArray(payload.journals)) {
    db.journals.push(...payload.journals.map((j) => ({ ...j, id: j.id || crypto.randomUUID(), userId })));
  }

  persistStore(db);
  return getUserWorkspace(userId);
}
