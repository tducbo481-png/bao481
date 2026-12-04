import React, { useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  LogOut,
  Save,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';
import type { WorkspaceData } from '../types/timemaster.ts';
import {
  exportWorkspaceCsv,
  exportWorkspaceExcel,
  exportWorkspaceJsonBackup,
} from '../utils/exportUtils.ts';

const TIMEZONES = [
  { value: 'Asia/Ho_Chi_Minh', label: 'Việt Nam (GMT+7)' },
  { value: 'Asia/Bangkok', label: 'Bangkok (GMT+7)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (GMT+9)' },
  { value: 'Asia/Singapore', label: 'Singapore (GMT+8)' },
  { value: 'UTC', label: 'UTC (GMT+0)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (PST/PDT)' },
];

export function SettingsView() {
  const { workspace, updateProfile, restoreBackup, logout, pushToast } = useWorkspace();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(workspace?.profile.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(workspace?.profile.avatarUrl ?? '');
  const [theme, setTheme] = useState<'light' | 'dark'>(workspace?.profile.settings.theme ?? 'light');
  const [timezone, setTimezone] = useState(workspace?.profile.settings.timezone ?? 'Asia/Ho_Chi_Minh');
  const [weekStartsOn, setWeekStartsOn] = useState<'monday' | 'sunday'>(
    workspace?.profile.settings.weekStartsOn ?? 'monday'
  );
  const [taskDueReminderMinutes, setTaskDueReminderMinutes] = useState(
    workspace?.profile.settings.taskDueReminderMinutes ?? 30
  );
  const [eventReminderMinutes, setEventReminderMinutes] = useState(
    workspace?.profile.settings.eventReminderMinutes ?? 15
  );
  const [habitReminderEnabled, setHabitReminderEnabled] = useState(
    workspace?.profile.settings.habitReminderEnabled ?? true
  );
  const [breakReminderAfterMinutes, setBreakReminderAfterMinutes] = useState(
    workspace?.profile.settings.breakReminderAfterMinutes ?? 90
  );
  const [saving, setSaving] = useState(false);

  if (!workspace) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({
        name,
        avatarUrl,
        settings: {
          ...workspace.profile.settings,
          theme,
          timezone,
          weekStartsOn,
          taskDueReminderMinutes,
          eventReminderMinutes,
          habitReminderEnabled,
          breakReminderAfterMinutes,
        },
      });
      pushToast('Đã lưu cài đặt cá nhân.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Không thể lưu cài đặt.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 250 * 1024) {
      pushToast('Vui lòng chọn ảnh nhỏ hơn 250KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRestoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<WorkspaceData>;
      await restoreBackup(parsed);
    } catch {
      pushToast('Tệp sao lưu JSON không hợp lệ.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-semibold">Hồ sơ & Tùy chỉnh cá nhân</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tài khoản đang đăng nhập: {workspace.profile.email}
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Lưu thay đổi</span>
          </button>
        </div>

        {/* Profile Identity */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <img
            src={avatarUrl || '/src/assets/images/avatar_timemaster_user_1796354162518.jpg'}
            alt={name}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Tên hiển thị
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Ảnh đại diện
              </label>
              <div className="flex gap-2">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
                >
                  Tải ảnh lên
                </button>
                <button
                  type="button"
                  onClick={() => setAvatarUrl('/src/assets/images/avatar_timemaster_user_1796354162518.jpg')}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Mặc định
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Display & Locale */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Giao diện (Light / Dark)
            </label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="light">Giao diện sáng (Light Mode)</option>
              <option value="dark">Giao diện tối (Dark Mode)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Múi giờ
            </label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Ngày đầu tuần trên Lịch
            </label>
            <select
              value={weekStartsOn}
              onChange={(e) => setWeekStartsOn(e.target.value as 'monday' | 'sunday')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="monday">Thứ Hai</option>
              <option value="sunday">Chủ Nhật</option>
            </select>
          </div>
        </div>

        {/* Notifications */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <h3 className="text-sm font-semibold">Tùy chỉnh thời gian thông báo & nhắc nhở</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nhắc việc sắp đến hạn trước (phút)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={taskDueReminderMinutes}
                onChange={(e) => setTaskDueReminderMinutes(Number(e.target.value) || 30)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nhắc lịch hẹn trước (phút)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={eventReminderMinutes}
                onChange={(e) => setEventReminderMinutes(Number(e.target.value) || 15)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Nhắc nghỉ ngơi sau tập trung (phút)
              </label>
              <input
                type="number"
                min={25}
                max={240}
                value={breakReminderAfterMinutes}
                onChange={(e) => setBreakReminderAfterMinutes(Number(e.target.value) || 90)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={habitReminderEnabled}
              onChange={(e) => setHabitReminderEnabled(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Bật nhắc nhở duy trì thói quen hàng ngày theo giờ đã đặt</span>
          </label>
        </div>
      </form>

      {/* Export, Backup & Restore */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold">Sao lưu, Khôi phục & Xuất dữ liệu</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Tải về báo cáo dạng CSV / Excel hoặc sao lưu toàn bộ dữ liệu cá nhân
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => exportWorkspaceCsv(workspace)}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Xuất CSV</span>
          </button>

          <button
            type="button"
            onClick={() => exportWorkspaceExcel(workspace)}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Xuất Excel (.xls)</span>
          </button>

          <button
            type="button"
            onClick={() => exportWorkspaceJsonBackup(workspace)}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Sao lưu JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Khôi phục từ tệp JSON</span>
          </button>
        </div>
      </div>

      {/* Account Sign Out */}
      <div className="bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">Phiên đăng nhập</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Đăng xuất khỏi tài khoản hiện tại hoặc chuyển sang tài khoản khác
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="px-4 py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-medium flex items-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Đăng xuất</span>
        </button>
      </div>
    </div>
  );
}
