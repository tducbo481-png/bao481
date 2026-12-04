import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pencil, Plus, Target, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { Goal, GoalMilestone, TaskCategory } from '../types/timemaster.ts';
import { CATEGORY_LABELS, formatShortDate, getTodayDateStr } from '../utils/timeUtils.ts';

function isGoalBehindSchedule(goal: Goal, todayStr: string): boolean {
  if (goal.status === 'completed' || goal.progress >= 100) return false;
  if (todayStr > goal.deadline) return true;
  const start = new Date(`${goal.startDate}T00:00:00`).getTime();
  const end = new Date(`${goal.deadline}T00:00:00`).getTime();
  const now = new Date(`${todayStr}T00:00:00`).getTime();
  if (end <= start) return false;
  const elapsedPct = Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100));
  return elapsedPct - goal.progress >= 15;
}

export function GoalsView() {
  const { workspace, addGoal, editGoal, removeGoal } = useWorkspace();
  const timezone = workspace?.profile.settings.timezone || 'Asia/Ho_Chi_Minh';
  const todayStr = getTodayDateStr(timezone);

  const [filterHorizon, setFilterHorizon] = useState<'all' | 'short_term' | 'long_term'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});

  // Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [horizon, setHorizon] = useState<'short_term' | 'long_term'>('short_term');
  const [category, setCategory] = useState<TaskCategory>('personal');
  const [startDate, setStartDate] = useState(todayStr);
  const [deadline, setDeadline] = useState(todayStr);
  const [milestonesDraft, setMilestonesDraft] = useState<GoalMilestone[]>([]);
  const [draftMilestoneText, setDraftMilestoneText] = useState('');

  const summary = useMemo(() => {
    if (!workspace) return { total: 0, completed: 0, behind: 0, avgProgress: 0 };
    const total = workspace.goals.length;
    const completed = workspace.goals.filter((g) => g.status === 'completed' || g.progress >= 100).length;
    const behind = workspace.goals.filter((g) => isGoalBehindSchedule(g, todayStr)).length;
    const avgProgress =
      total > 0 ? Math.round(workspace.goals.reduce((s, g) => s + g.progress, 0) / total) : 0;
    return { total, completed, behind, avgProgress };
  }, [todayStr, workspace]);

  if (!workspace) return null;

  const filteredGoals = workspace.goals.filter((g) =>
    filterHorizon === 'all' ? true : g.horizon === filterHorizon
  );

  const openCreate = () => {
    setEditingGoal(null);
    setTitle('');
    setDescription('');
    setHorizon('short_term');
    setCategory('personal');
    setStartDate(todayStr);
    setDeadline(todayStr);
    setMilestonesDraft([]);
    setDraftMilestoneText('');
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditingGoal(g);
    setTitle(g.title);
    setDescription(g.description);
    setHorizon(g.horizon);
    setCategory(g.category);
    setStartDate(g.startDate);
    setDeadline(g.deadline);
    setMilestonesDraft(g.milestones);
    setDraftMilestoneText('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const doneCount = milestonesDraft.filter((m) => m.completed).length;
    const computedProgress =
      milestonesDraft.length > 0
        ? Math.round((doneCount / milestonesDraft.length) * 100)
        : editingGoal?.progress ?? 0;

    const payload = {
      title: title.trim(),
      description: description.trim(),
      horizon,
      category,
      startDate,
      deadline,
      milestones: milestonesDraft,
      progress: computedProgress,
      status: computedProgress >= 100 ? ('completed' as const) : ('active' as const),
    };

    if (editingGoal) {
      await editGoal(editingGoal.id, payload);
    } else {
      await addGoal(payload);
    }
    setModalOpen(false);
  };

  const toggleMilestone = async (goal: Goal, milestoneId: string) => {
    const updatedMilestones = goal.milestones.map((m) =>
      m.id === milestoneId ? { ...m, completed: !m.completed } : m
    );
    const doneCount = updatedMilestones.filter((m) => m.completed).length;
    const progress =
      updatedMilestones.length > 0
        ? Math.round((doneCount / updatedMilestones.length) * 100)
        : goal.progress;
    await editGoal(goal.id, {
      milestones: updatedMilestones,
      progress,
      status: progress >= 100 ? 'completed' : 'active',
    });
  };

  const addMilestoneInline = async (goal: Goal) => {
    const text = (milestoneInputs[goal.id] || '').trim();
    if (!text) return;
    const nextMilestones: GoalMilestone[] = [
      ...goal.milestones,
      { id: `${Date.now()}-${Math.random()}`, title: text, completed: false },
    ];
    const doneCount = nextMilestones.filter((m) => m.completed).length;
    const progress = Math.round((doneCount / nextMilestones.length) * 100);
    setMilestoneInputs((prev) => ({ ...prev, [goal.id]: '' }));
    await editGoal(goal.id, {
      milestones: nextMilestones,
      progress,
      status: progress >= 100 ? 'completed' : 'active',
    });
  };

  return (
    <div className="space-y-6">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Tổng mục tiêu</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{summary.total}</p>
        </div>
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Đã hoàn thành</p>
          <p className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {summary.completed}
          </p>
        </div>
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Tiến độ trung bình</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{summary.avgProgress}%</p>
        </div>
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500">Cảnh báo chậm tiến độ</p>
          <p
            className={`text-2xl font-bold tabular-nums mt-1 ${
              summary.behind > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {summary.behind}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          {(
            [
              { id: 'all', label: 'Tất cả mục tiêu' },
              { id: 'short_term', label: 'Ngắn hạn' },
              { id: 'long_term', label: 'Dài hạn' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterHorizon(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                filterHorizon === tab.id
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
          onClick={openCreate}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo mục tiêu</span>
        </button>
      </div>

      {/* Goals Grid */}
      {filteredGoals.length === 0 ? (
        <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <Target className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm text-slate-500">Chưa có mục tiêu nào trong nhóm này.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filteredGoals.map((goal) => {
            const behind = isGoalBehindSchedule(goal, todayStr);
            return (
              <div
                key={goal.id}
                className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>{goal.horizon === 'long_term' ? 'Mục tiêu dài hạn' : 'Mục tiêu ngắn hạn'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[goal.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Hạn {formatShortDate(goal.deadline)}</span>
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                        {goal.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        aria-label="Sửa mục tiêu"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeGoal(goal.id)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                        aria-label="Xóa mục tiêu"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {goal.description && (
                    <p className="text-sm text-slate-600 dark:text-slate-400">{goal.description}</p>
                  )}

                  {behind && (
                    <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Tiến độ đang chậm so với thời gian còn lại. Hãy phân bổ thêm thời gian tuần này.</span>
                    </div>
                  )}

                  {/* Progress */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-600 dark:text-slate-400">
                        {goal.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Đã hoàn thành mục tiêu
                          </span>
                        ) : (
                          'Tiến độ hiện tại'
                        )}
                      </span>
                      <span className="font-semibold tabular-nums">{goal.progress}%</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          goal.progress >= 100 ? 'bg-emerald-600' : behind ? 'bg-amber-500' : 'bg-indigo-600'
                        }`}
                        style={{ width: `${goal.progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Milestones */}
                  <div className="pt-2 space-y-1.5">
                    <p className="text-xs font-medium text-slate-500">Các cột mốc nhiệm vụ nhỏ</p>
                    {goal.milestones.map((m) => (
                      <label key={m.id} className="flex items-center gap-2.5 text-sm cursor-pointer py-0.5">
                        <input
                          type="checkbox"
                          checked={m.completed}
                          onChange={() => toggleMilestone(goal, m.id)}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                        <span
                          className={
                            m.completed
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-700 dark:text-slate-200'
                          }
                        >
                          {m.title}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Add milestone inline */}
                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <input
                    type="text"
                    value={milestoneInputs[goal.id] || ''}
                    onChange={(e) =>
                      setMilestoneInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addMilestoneInline(goal);
                      }
                    }}
                    placeholder="Thêm cột mốc mới..."
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addMilestoneInline(goal)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                  >
                    Thêm
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="w-full max-w-lg bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">
                {editingGoal ? 'Chỉnh sửa mục tiêu' : 'Tạo mục tiêu mới'}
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
                  Tên mục tiêu
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  placeholder="Ví dụ: Đạt chứng chỉ ngoại ngữ hoặc Ra mắt sản phẩm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Mô tả
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tầm hạn
                  </label>
                  <select
                    value={horizon}
                    onChange={(e) => setHorizon(e.target.value as 'short_term' | 'long_term')}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  >
                    <option value="short_term">Ngắn hạn</option>
                    <option value="long_term">Dài hạn</option>
                  </select>
                </div>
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
                    Bắt đầu
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Thời hạn
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Chia nhỏ thành cột mốc
                </label>
                {milestonesDraft.map((m) => (
                  <div key={m.id} className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-lg">
                    <span>{m.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setMilestonesDraft((prev) => prev.filter((item) => item.id !== m.id))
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
                    value={draftMilestoneText}
                    onChange={(e) => setDraftMilestoneText(e.target.value)}
                    placeholder="Nhập cột mốc..."
                    className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!draftMilestoneText.trim()) return;
                      setMilestonesDraft((prev) => [
                        ...prev,
                        { id: `${Date.now()}-${Math.random()}`, title: draftMilestoneText.trim(), completed: false },
                      ]);
                      setDraftMilestoneText('');
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer"
                  >
                    Thêm mốc
                  </button>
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
                  Lưu mục tiêu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
