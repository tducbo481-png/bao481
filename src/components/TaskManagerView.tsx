import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  GripVertical,
  Pencil,
  Play,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type {
  RecurrenceType,
  SubTask,
  Task,
  TaskCategory,
  TaskPriority,
  TaskStatus,
} from '../types/timemaster.ts';
import {
  CATEGORY_LABELS,
  formatShortDate,
  getTodayDateStr,
  PRIORITY_LABELS,
  RECURRENCE_LABELS,
  STATUS_LABELS,
} from '../utils/timeUtils.ts';

export function TaskManagerView() {
  const {
    workspace,
    globalSearch,
    setGlobalSearch,
    addTask,
    editTask,
    removeTask,
    reorderTaskList,
    setFocusedTaskForPomodoro,
    setActiveNav,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>('all');
  const [sortBy, setSortBy] = useState<'custom' | 'priority' | 'dueDate' | 'duration'>('custom');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [newSubtaskText, setNewSubtaskText] = useState<Record<string, string>>({});

  // Form state
  const todayDefault = getTodayDateStr(workspace?.profile.settings.timezone);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(todayDefault);
  const [dueDate, setDueDate] = useState(todayDefault);
  const [dueTime, setDueTime] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [category, setCategory] = useState<TaskCategory>('work');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [recurrence, setRecurrence] = useState<RecurrenceType>('none');
  const [goalId, setGoalId] = useState('');
  const [checklistDraft, setChecklistDraft] = useState<SubTask[]>([]);
  const [draftItemText, setDraftItemText] = useState('');

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setStartDate(todayDefault);
    setDueDate(todayDefault);
    setDueTime('');
    setEstimatedMinutes(45);
    setCategory('work');
    setPriority('medium');
    setStatus('todo');
    setRecurrence('none');
    setGoalId('');
    setChecklistDraft([]);
    setDraftItemText('');
    setModalOpen(true);
  };

  const openEditModal = (t: Task) => {
    setEditingTask(t);
    setTitle(t.title);
    setDescription(t.description);
    setStartDate(t.startDate);
    setDueDate(t.dueDate);
    setDueTime(t.dueTime || '');
    setEstimatedMinutes(t.estimatedMinutes);
    setCategory(t.category);
    setPriority(t.priority);
    setStatus(t.status);
    setRecurrence(t.recurrence);
    setGoalId(t.goalId || '');
    setChecklistDraft(t.checklist);
    setDraftItemText('');
    setModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      description: description.trim(),
      startDate,
      dueDate,
      dueTime: dueTime || undefined,
      estimatedMinutes,
      category,
      priority,
      status,
      recurrence,
      checklist: checklistDraft,
      goalId: goalId || undefined,
    };
    if (editingTask) {
      await editTask(editingTask.id, payload);
    } else {
      await addTask(payload);
    }
    setModalOpen(false);
  };

  const filteredTasks = useMemo(() => {
    if (!workspace) return [];
    const q = globalSearch.trim().toLowerCase();
    const priorityWeight: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

    const list = workspace.tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'priority') {
      return [...list].sort((a, b) => priorityWeight[a.priority] - priorityWeight[b.priority]);
    }
    if (sortBy === 'dueDate') {
      return [...list].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    }
    if (sortBy === 'duration') {
      return [...list].sort((a, b) => b.estimatedMinutes - a.estimatedMinutes);
    }
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [categoryFilter, globalSearch, priorityFilter, sortBy, statusFilter, workspace]);

  if (!workspace) return null;

  const handleDropOnTask = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const allIds = workspace.tasks.map((t) => t.id);
    const fromIdx = allIds.indexOf(draggedId);
    const toIdx = allIds.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextIds = [...allIds];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);
    setDraggedId(null);
    await reorderTaskList(nextIds);
  };

  const toggleSubtask = async (task: Task, subId: string) => {
    const updatedChecklist = task.checklist.map((c) =>
      c.id === subId ? { ...c, completed: !c.completed } : c
    );
    await editTask(task.id, { checklist: updatedChecklist });
  };

  const addInlineSubtask = async (task: Task) => {
    const text = (newSubtaskText[task.id] || '').trim();
    if (!text) return;
    const nextChecklist: SubTask[] = [
      ...task.checklist,
      { id: `${Date.now()}-${Math.random()}`, title: text, completed: false },
    ];
    setNewSubtaskText((prev) => ({ ...prev, [task.id]: '' }));
    await editTask(task.id, { checklist: nextChecklist });
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">Quản lý công việc</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Kéo thả biểu tượng nắm giữ bên trái để thay đổi thứ tự ưu tiên cá nhân
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center gap-2 self-start sm:self-auto whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo công việc mới</span>
          </button>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Tìm theo tên hoặc mô tả..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | TaskStatus)}
            aria-label="Lọc trạng thái"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="all">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            aria-label="Lọc ưu tiên"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            <option value="all">Mọi mức ưu tiên</option>
            {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | TaskCategory)}
              aria-label="Lọc danh mục"
              className="w-1/2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="all">Danh mục</option>
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sắp xếp"
              className="w-1/2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="custom">Thứ tự tay</option>
              <option value="priority">Ưu tiên</option>
              <option value="dueDate">Hạn chót</option>
              <option value="duration">Thời lượng</option>
            </select>
          </div>
        </div>
      </div>

      {/* Task List */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {filteredTasks.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-slate-500">Không có công việc nào khớp bộ lọc hiện tại.</p>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
            >
              Thêm công việc đầu tiên
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTasks.map((task) => {
              const isExpanded = expandedTaskId === task.id;
              const subDone = task.checklist.filter((c) => c.completed).length;

              return (
                <div
                  key={task.id}
                  draggable={sortBy === 'custom'}
                  onDragStart={() => setDraggedId(task.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropOnTask(task.id)}
                  className={`p-4 transition-colors ${
                    draggedId === task.id ? 'opacity-50 bg-slate-50 dark:bg-slate-800/40' : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {sortBy === 'custom' && (
                        <span
                          className="mt-1 text-slate-300 dark:text-slate-600 cursor-grab active:cursor-grabbing shrink-0"
                          title="Kéo để sắp xếp lại"
                        >
                          <GripVertical className="w-4 h-4" />
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          editTask(task.id, {
                            status: task.status === 'done' ? 'todo' : 'done',
                          })
                        }
                        className="mt-0.5 text-slate-400 hover:text-emerald-600 cursor-pointer shrink-0"
                        aria-label={`Đổi trạng thái ${task.title}`}
                      >
                        {task.status === 'done' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                            className={`text-sm font-semibold text-left cursor-pointer ${
                              task.status === 'done'
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {task.title}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                          <span
                            className={`font-medium ${
                              task.status === 'overdue'
                                ? 'text-red-600 dark:text-red-400'
                                : task.status === 'done'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : task.status === 'in_progress'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : ''
                            }`}
                          >
                            {STATUS_LABELS[task.status]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              task.priority === 'urgent'
                                ? 'text-red-600 dark:text-red-400 font-medium'
                                : task.priority === 'high'
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : ''
                            }
                          >
                            Ưu tiên {PRIORITY_LABELS[task.priority]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{CATEGORY_LABELS[task.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {formatShortDate(task.startDate)} → {formatShortDate(task.dueDate)}
                            {task.dueTime ? ` (${task.dueTime})` : ''}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Dự kiến {task.estimatedMinutes}p (Đã tập trung {task.actualFocusMinutes}p)
                          </span>
                          {task.recurrence !== 'none' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Repeat className="w-3 h-3" />
                                {RECURRENCE_LABELS[task.recurrence]}
                              </span>
                            </>
                          )}
                          {task.checklist.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                Checklist {subDone}/{task.checklist.length}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex items-center gap-2 shrink-0 pl-7 lg:pl-0">
                      <select
                        value={task.status}
                        onChange={(e) => editTask(task.id, { status: e.target.value as TaskStatus })}
                        aria-label="Cập nhật trạng thái"
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        {Object.entries(STATUS_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setFocusedTaskForPomodoro(task.id);
                          setActiveNav('pomodoro');
                        }}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-400 cursor-pointer"
                        title="Bắt đầu Pomodoro cho việc này"
                        aria-label="Bắt đầu Pomodoro"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Chỉnh sửa"
                        aria-label="Chỉnh sửa công việc"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => removeTask(task.id)}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/50 text-slate-500 hover:text-red-600 cursor-pointer"
                        title="Xóa"
                        aria-label="Xóa công việc"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Description & Subtask Checklist */}
                  {isExpanded && (
                    <div className="mt-3 pt-3 pl-8 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      {task.description && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          {task.description}
                        </p>
                      )}
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Checklist nhiệm vụ nhỏ
                        </p>
                        {task.checklist.map((sub) => (
                          <label
                            key={sub.id}
                            className="flex items-center gap-2.5 text-sm cursor-pointer py-1"
                          >
                            <input
                              type="checkbox"
                              checked={sub.completed}
                              onChange={() => toggleSubtask(task, sub.id)}
                              className="rounded border-slate-300 text-indigo-600"
                            />
                            <span
                              className={
                                sub.completed
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-700 dark:text-slate-200'
                              }
                            >
                              {sub.title}
                            </span>
                          </label>
                        ))}
                        <div className="flex items-center gap-2 pt-1 max-w-md">
                          <input
                            type="text"
                            value={newSubtaskText[task.id] || ''}
                            onChange={(e) =>
                              setNewSubtaskText((prev) => ({ ...prev, [task.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addInlineSubtask(task);
                              }
                            }}
                            placeholder="Thêm nhiệm vụ nhỏ..."
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => addInlineSubtask(task)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-medium cursor-pointer"
                          >
                            Thêm
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create/Edit Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 overflow-y-auto">
          <div className="w-full max-w-xl bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl my-8">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">
                {editingTask ? 'Chỉnh sửa công việc' : 'Tạo công việc mới'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Tên công việc
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  placeholder="Ví dụ: Hoàn thiện đề xuất dự án"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Mô tả chi tiết
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  placeholder="Ghi chú bối cảnh, tài liệu liên quan..."
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngày bắt đầu
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Hạn hoàn thành
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Giờ hạn (tùy chọn)
                  </label>
                  <input
                    type="time"
                    value={dueTime}
                    onChange={(e) => setDueTime(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Thời lượng (phút)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    step={5}
                    value={estimatedMinutes}
                    onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 30)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
                    Ưu tiên
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    {Object.entries(PRIORITY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Trạng thái
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    {Object.entries(STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Lặp lại
                  </label>
                  <select
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    {Object.entries(RECURRENCE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {workspace.goals.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Gắn vào mục tiêu (tùy chọn)
                  </label>
                  <select
                    value={goalId}
                    onChange={(e) => setGoalId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="">Không gắn mục tiêu</option>
                    {workspace.goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Checklist builder */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Nhiệm vụ nhỏ (Checklist)
                </label>
                {checklistDraft.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-lg">
                    <span>{item.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setChecklistDraft((prev) => prev.filter((c) => c.id !== item.id))
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draftItemText}
                    onChange={(e) => setDraftItemText(e.target.value)}
                    placeholder="Nhập bước thực hiện..."
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!draftItemText.trim()) return;
                      setChecklistDraft((prev) => [
                        ...prev,
                        { id: `${Date.now()}-${Math.random()}`, title: draftItemText.trim(), completed: false },
                      ]);
                      setDraftItemText('');
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Thêm bước
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium cursor-pointer"
                >
                  {editingTask ? 'Cập nhật' : 'Lưu công việc'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
