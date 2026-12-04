import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  createEvent,
  createGoal,
  createHabit,
  createTask,
  deleteEvent,
  deleteGoal,
  deleteHabit,
  deleteJournal,
  deleteTask,
  getOrCreateDemoAccount,
  getUserWorkspace,
  logPomodoroSession,
  loginUser,
  registerUser,
  reorderTasks,
  restoreUserWorkspace,
  updateEvent,
  updateGoal,
  updateHabit,
  updateTask,
  updateUserProfile,
  upsertJournal,
  toggleHabitDate,
  verifyAuthToken,
} from './src/server/store.ts';
import type { AIPlanBlock, WorkspaceData } from './src/types/timemaster.ts';

interface AuthRequest extends Request {
  userId?: string;
}

const app = express();
app.use(express.json({ limit: '2mb' }));

function isSafeAvatarUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  if (url.startsWith('/src/assets/')) return true;
  if (url.startsWith('https://') && url.length <= 500) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url) && url.length <= 400_000) {
    return true;
  }
  return false;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const userId = verifyAuthToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }
  req.userId = userId;
  next();
}

// --- Auth Routes ---
app.post('/api/auth/register', (req, res) => {
  try {
    const { email, password, name, includeSampleData } = req.body ?? {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Email không hợp lệ.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Mật khẩu phải từ 6 đến 128 ký tự.' });
      return;
    }
    if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80) {
      res.status(400).json({ error: 'Tên hiển thị phải từ 2 đến 80 ký tự.' });
      return;
    }
    const result = registerUser({
      email,
      password,
      name,
      includeSampleData: includeSampleData !== false,
    });
    res.status(201).json(result);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'Email này đã được đăng ký. Vui lòng đăng nhập.' });
      return;
    }
    console.error('Register error:', err);
    res.status(500).json({ error: 'Không thể tạo tài khoản lúc này.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ email và mật khẩu.' });
      return;
    }
    const result = loginUser(email, password);
    res.json(result);
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'INVALID_CREDENTIALS') {
      res.status(401).json({ error: 'Email hoặc mật khẩu chưa chính xác.' });
      return;
    }
    console.error('Login error:', err);
    res.status(500).json({ error: 'Đăng nhập thất bại.' });
  }
});

app.post('/api/auth/demo', (_req, res) => {
  try {
    const result = getOrCreateDemoAccount();
    res.json(result);
  } catch (err) {
    console.error('Demo auth error:', err);
    res.status(500).json({ error: 'Không thể khởi tạo tài khoản trải nghiệm.' });
  }
});

// --- Workspace & Profile Routes ---
app.get('/api/workspace', requireAuth, (req: AuthRequest, res) => {
  const workspace = getUserWorkspace(req.userId!);
  if (!workspace) {
    res.status(404).json({ error: 'Không tìm thấy dữ liệu người dùng.' });
    return;
  }
  res.json(workspace);
});

app.put('/api/profile', requireAuth, (req: AuthRequest, res) => {
  const { name, avatarUrl, settings, dismissedNotificationIds } = req.body ?? {};
  if (avatarUrl !== undefined && !isSafeAvatarUrl(avatarUrl)) {
    res.status(400).json({ error: 'Ảnh đại diện không hợp lệ.' });
    return;
  }
  const updated = updateUserProfile(req.userId!, {
    name,
    avatarUrl,
    settings,
    dismissedNotificationIds,
  });
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy hồ sơ.' });
    return;
  }
  res.json(updated);
});

// --- Tasks ---
app.post('/api/tasks', requireAuth, (req: AuthRequest, res) => {
  const body = req.body ?? {};
  if (typeof body.title !== 'string' || !body.title.trim()) {
    res.status(400).json({ error: 'Tên công việc không được để trống.' });
    return;
  }
  const task = createTask(req.userId!, {
    title: body.title.trim().slice(0, 160),
    description: typeof body.description === 'string' ? body.description.slice(0, 2000) : '',
    startDate: typeof body.startDate === 'string' ? body.startDate : new Date().toISOString().slice(0, 10),
    dueDate: typeof body.dueDate === 'string' ? body.dueDate : new Date().toISOString().slice(0, 10),
    dueTime: typeof body.dueTime === 'string' ? body.dueTime : undefined,
    estimatedMinutes: Math.max(5, Math.min(1440, Number(body.estimatedMinutes) || 30)),
    category: body.category || 'work',
    priority: body.priority || 'medium',
    status: body.status || 'todo',
    recurrence: body.recurrence || 'none',
    checklist: Array.isArray(body.checklist) ? body.checklist : [],
    goalId: typeof body.goalId === 'string' && body.goalId ? body.goalId : undefined,
  });
  res.status(201).json(task);
});

app.put('/api/tasks/reorder', requireAuth, (req: AuthRequest, res) => {
  const { orderedIds } = req.body ?? {};
  if (!Array.isArray(orderedIds)) {
    res.status(400).json({ error: 'Danh sách sắp xếp không hợp lệ.' });
    return;
  }
  const tasks = reorderTasks(req.userId!, orderedIds);
  res.json(tasks);
});

app.put('/api/tasks/:id', requireAuth, (req: AuthRequest, res) => {
  const result = updateTask(req.userId!, String(req.params.id), req.body ?? {});
  if (!result) {
    res.status(404).json({ error: 'Không tìm thấy công việc.' });
    return;
  }
  res.json(result);
});

app.delete('/api/tasks/:id', requireAuth, (req: AuthRequest, res) => {
  const ok = deleteTask(req.userId!, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Không tìm thấy công việc.' });
    return;
  }
  res.json({ success: true });
});

// --- Calendar Events ---
app.post('/api/events', requireAuth, (req: AuthRequest, res) => {
  const body = req.body ?? {};
  if (typeof body.title !== 'string' || !body.title.trim()) {
    res.status(400).json({ error: 'Tên sự kiện không được để trống.' });
    return;
  }
  const evt = createEvent(req.userId!, {
    title: body.title.trim().slice(0, 160),
    description: typeof body.description === 'string' ? body.description.slice(0, 1000) : '',
    date: typeof body.date === 'string' ? body.date : new Date().toISOString().slice(0, 10),
    startTime: typeof body.startTime === 'string' ? body.startTime : '09:00',
    endTime: typeof body.endTime === 'string' ? body.endTime : '10:00',
    category: body.category || 'work',
    linkedTaskId: typeof body.linkedTaskId === 'string' && body.linkedTaskId ? body.linkedTaskId : undefined,
    reminderMinutes: Number(body.reminderMinutes) >= 0 ? Number(body.reminderMinutes) : 15,
    location: typeof body.location === 'string' ? body.location.slice(0, 120) : undefined,
  });
  res.status(201).json(evt);
});

app.put('/api/events/:id', requireAuth, (req: AuthRequest, res) => {
  const updated = updateEvent(req.userId!, String(req.params.id), req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy sự kiện.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/events/:id', requireAuth, (req: AuthRequest, res) => {
  const ok = deleteEvent(req.userId!, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Không tìm thấy sự kiện.' });
    return;
  }
  res.json({ success: true });
});

// --- Habits ---
app.post('/api/habits', requireAuth, (req: AuthRequest, res) => {
  const body = req.body ?? {};
  if (typeof body.title !== 'string' || !body.title.trim()) {
    res.status(400).json({ error: 'Tên thói quen không được để trống.' });
    return;
  }
  const habit = createHabit(req.userId!, {
    title: body.title.trim().slice(0, 120),
    description: typeof body.description === 'string' ? body.description.slice(0, 500) : '',
    category: body.category || 'health',
    targetDaysPerWeek: Math.max(1, Math.min(7, Number(body.targetDaysPerWeek) || 7)),
    reminderTime: typeof body.reminderTime === 'string' ? body.reminderTime : '08:00',
  });
  res.status(201).json(habit);
});

app.put('/api/habits/:id', requireAuth, (req: AuthRequest, res) => {
  const updated = updateHabit(req.userId!, String(req.params.id), req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy thói quen.' });
    return;
  }
  res.json(updated);
});

app.post('/api/habits/:id/toggle', requireAuth, (req: AuthRequest, res) => {
  const date = typeof req.body?.date === 'string' ? req.body.date : new Date().toISOString().slice(0, 10);
  const updated = toggleHabitDate(req.userId!, String(req.params.id), date);
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy thói quen.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/habits/:id', requireAuth, (req: AuthRequest, res) => {
  const ok = deleteHabit(req.userId!, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Không tìm thấy thói quen.' });
    return;
  }
  res.json({ success: true });
});

// --- Pomodoro ---
app.post('/api/pomodoro', requireAuth, (req: AuthRequest, res) => {
  const body = req.body ?? {};
  const result = logPomodoroSession(req.userId!, {
    taskId: typeof body.taskId === 'string' && body.taskId ? body.taskId : undefined,
    taskTitle: typeof body.taskTitle === 'string' && body.taskTitle ? body.taskTitle : undefined,
    mode: body.mode === 'short_break' || body.mode === 'long_break' ? body.mode : 'focus',
    durationMinutes: Math.max(1, Math.min(180, Number(body.durationMinutes) || 25)),
    date: typeof body.date === 'string' ? body.date : new Date().toISOString().slice(0, 10),
  });
  res.status(201).json(result);
});

// --- Goals ---
app.post('/api/goals', requireAuth, (req: AuthRequest, res) => {
  const body = req.body ?? {};
  if (typeof body.title !== 'string' || !body.title.trim()) {
    res.status(400).json({ error: 'Tên mục tiêu không được để trống.' });
    return;
  }
  const goal = createGoal(req.userId!, {
    title: body.title.trim().slice(0, 160),
    description: typeof body.description === 'string' ? body.description.slice(0, 1000) : '',
    horizon: body.horizon === 'long_term' ? 'long_term' : 'short_term',
    category: body.category || 'personal',
    startDate: typeof body.startDate === 'string' ? body.startDate : new Date().toISOString().slice(0, 10),
    deadline: typeof body.deadline === 'string' ? body.deadline : new Date().toISOString().slice(0, 10),
    progress: Math.max(0, Math.min(100, Number(body.progress) || 0)),
    milestones: Array.isArray(body.milestones) ? body.milestones : [],
    status: body.status === 'completed' ? 'completed' : 'active',
  });
  res.status(201).json(goal);
});

app.put('/api/goals/:id', requireAuth, (req: AuthRequest, res) => {
  const updated = updateGoal(req.userId!, String(req.params.id), req.body ?? {});
  if (!updated) {
    res.status(404).json({ error: 'Không tìm thấy mục tiêu.' });
    return;
  }
  res.json(updated);
});

app.delete('/api/goals/:id', requireAuth, (req: AuthRequest, res) => {
  const ok = deleteGoal(req.userId!, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Không tìm thấy mục tiêu.' });
    return;
  }
  res.json({ success: true });
});

// --- Journals ---
app.post('/api/journals', requireAuth, (req: AuthRequest, res) => {
  const body = req.body ?? {};
  if (typeof body.date !== 'string') {
    res.status(400).json({ error: 'Thiếu ngày nhật ký.' });
    return;
  }
  const entry = upsertJournal(req.userId!, {
    date: body.date,
    mood: body.mood || 'good',
    doneToday: typeof body.doneToday === 'string' ? body.doneToday.slice(0, 3000) : '',
    achievements: typeof body.achievements === 'string' ? body.achievements.slice(0, 2000) : '',
    improvements: typeof body.improvements === 'string' ? body.improvements.slice(0, 2000) : '',
    notes: typeof body.notes === 'string' ? body.notes.slice(0, 3000) : '',
  });
  res.json(entry);
});

app.delete('/api/journals/:id', requireAuth, (req: AuthRequest, res) => {
  const ok = deleteJournal(req.userId!, String(req.params.id));
  if (!ok) {
    res.status(404).json({ error: 'Không tìm thấy nhật ký.' });
    return;
  }
  res.json({ success: true });
});

// --- Backup & Restore ---
app.post('/api/data/restore', requireAuth, (req: AuthRequest, res) => {
  const restored = restoreUserWorkspace(req.userId!, (req.body ?? {}) as Partial<WorkspaceData>);
  if (!restored) {
    res.status(404).json({ error: 'Không thể khôi phục dữ liệu.' });
    return;
  }
  res.json(restored);
});

// --- Gemini AI Assistant ---
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function summarizeWorkspaceContext(workspace: WorkspaceData): string {
  const today = new Date().toISOString().slice(0, 10);
  const nowTime = new Date().toTimeString().slice(0, 5);
  return JSON.stringify({
    today,
    currentTime: nowTime,
    userName: workspace.profile.name,
    tasks: workspace.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      status: t.status,
      category: t.category,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      estimatedMinutes: t.estimatedMinutes,
      actualFocusMinutes: t.actualFocusMinutes,
    })),
    eventsTodayAndUpcoming: workspace.events.filter((e) => e.date >= today).slice(0, 20),
    habits: workspace.habits.map((h) => ({
      title: h.title,
      targetDaysPerWeek: h.targetDaysPerWeek,
      completedToday: h.completedDates.includes(today),
      totalRecentCompletions: h.completedDates.length,
    })),
    goals: workspace.goals.map((g) => ({
      title: g.title,
      horizon: g.horizon,
      progress: g.progress,
      deadline: g.deadline,
      status: g.status,
    })),
    recentPomodoroMinutes: workspace.pomodoroSessions
      .filter((s) => s.mode === 'focus')
      .reduce((acc, s) => acc + s.durationMinutes, 0),
  });
}

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra mục Settings > Secrets.',
    });
    return;
  }
  const workspace = getUserWorkspace(req.userId!);
  if (!workspace) {
    res.status(404).json({ error: 'Không tìm thấy dữ liệu người dùng.' });
    return;
  }

  const { message, history } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Vui lòng nhập câu hỏi cho Trợ lý AI.' });
    return;
  }

  const contextSummary = summarizeWorkspaceContext(workspace);
  const conversationText = Array.isArray(history)
    ? history
        .slice(-6)
        .map((m: { role?: string; content?: string }) => `${m.role === 'user' ? 'Người dùng' : 'Trợ lý'}: ${m.content ?? ''}`)
        .join('\n')
    : '';

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Dữ liệu thời gian thực của người dùng:\n${contextSummary}\n\nLịch sử hội thoại gần đây:\n${conversationText}\n\nCâu hỏi hiện tại của người dùng: ${message.trim()}`,
      config: {
        systemInstruction:
          'Bạn là Trợ lý AI Quản lý Thời gian cá nhân của ứng dụng TIME MASTER. Hãy trả lời bằng tiếng Việt tự nhiên, súc tích, rõ ràng, thực tế và mang tính hành động cao dựa trên dữ liệu thực tế của người dùng (công việc, mức ưu tiên, việc quá hạn, lịch trình, thói quen, mục tiêu, phiên Pomodoro). Phát hiện nếu lịch trình bị quá tải (>8 giờ/ngày hoặc có xung đột giờ), chỉ ra thời gian chưa tối ưu, và đề xuất khung giờ nghỉ ngơi hợp lý. Không bịa số liệu không có trong dữ liệu.',
      },
    });
    res.json({ reply: response.text ?? 'Tôi chưa thể tạo phản hồi lúc này, bạn vui lòng thử lại.' });
  } catch (err: unknown) {
    console.error('Gemini chat error:', err);
    res.status(502).json({
      error: 'Trợ lý AI gặp sự cố khi xử lý yêu cầu. Vui lòng thử lại sau.',
    });
  }
});

app.post('/api/ai/daily-plan', requireAuth, async (req: AuthRequest, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra mục Settings > Secrets.',
    });
    return;
  }
  const workspace = getUserWorkspace(req.userId!);
  if (!workspace) {
    res.status(404).json({ error: 'Không tìm thấy dữ liệu người dùng.' });
    return;
  }

  const contextSummary = summarizeWorkspaceContext(workspace);
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Hãy lập lịch trình tối ưu cho ngày hôm nay dựa trên dữ liệu cá nhân sau:\n${contextSummary}\n\nYêu cầu: Sắp xếp các công việc chưa xong theo độ ưu tiên (urgent/high/overdue trước), tránh trùng với các sự kiện cố định hiện có, xen kẽ thời gian nghỉ ngơi hợp lý và nhắc thói quen còn thiếu.`,
      config: {
        systemInstruction:
          'Bạn là AI Daily Planner của TIME MASTER. Trả về JSON đúng schema tiếng Việt, khung giờ hợp lý dạng HH:mm từ 07:00 đến 22:30, giải thích ngắn gọn lý do chọn khung giờ và cảnh báo nếu khối lượng việc hôm nay bị quá tải.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: 'Nhận xét tổng quan và đánh giá mức độ tải hôm nay' },
            overloadWarning: { type: Type.STRING, description: 'Cảnh báo quá tải hoặc để trống nếu ổn' },
            blocks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  startTime: { type: Type.STRING, description: 'HH:mm' },
                  endTime: { type: Type.STRING, description: 'HH:mm' },
                  category: {
                    type: Type.STRING,
                    description: 'Một trong các giá trị: work, study, health, personal, leisure, rest',
                  },
                  reason: { type: Type.STRING },
                  linkedTaskId: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary?: string;
      overloadWarning?: string;
      blocks?: AIPlanBlock[];
    };
    res.json({
      summary: parsed.summary ?? 'Lịch trình gợi ý cho hôm nay đã sẵn sàng.',
      overloadWarning: parsed.overloadWarning ?? '',
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
    });
  } catch (err) {
    console.error('Gemini daily-plan error:', err);
    res.status(502).json({ error: 'Không thể tạo lịch trình AI lúc này. Vui lòng thử lại.' });
  }
});

// --- Vite / Static Serving ---
async function startServer() {
  const PORT = 3000;
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TIME MASTER server listening on port ${PORT}`);
  });
}

startServer();
