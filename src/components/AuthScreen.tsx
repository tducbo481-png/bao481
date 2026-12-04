import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Loader2, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext.tsx';

export function AuthScreen() {
  const { login, register, loginDemo, loading, authError } = useWorkspace();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [includeSampleData, setIncludeSampleData] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (mode === 'register' && name.trim().length < 2) {
      setLocalError('Vui lòng nhập tên hiển thị (tối thiểu 2 ký tự).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalError('Địa chỉ email chưa đúng định dạng.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password, includeSampleData);
      }
    } catch {
      // handled in context authError
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-center px-4 py-8 lg:px-12">
      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Editorial Overview */}
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-8 lg:p-10">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <span className="text-lg font-bold tracking-tight text-slate-900">TIME MASTER</span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
                Làm chủ thời gian, làm chủ cuộc sống
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Hệ thống điều hành cuộc sống cá nhân kết hợp quản lý công việc, lịch trình trực quan, thói quen bền vững, Pomodoro và trợ lý AI lập kế hoạch mỗi ngày.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <p className="text-sm font-semibold text-slate-900">AI Daily Planner</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Tự động sắp xếp thứ tự ưu tiên và phát hiện lịch trình quá tải.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <p className="text-sm font-semibold text-slate-900">Cân bằng cuộc sống</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Theo dõi tỷ lệ phân bổ giữa công việc, học tập, sức khỏe và nghỉ ngơi.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <p className="text-sm font-semibold text-slate-900">Dữ liệu riêng tư</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Mỗi tài khoản lưu trữ độc lập, hỗ trợ sao lưu và xuất CSV / Excel.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 rounded-xl overflow-hidden border border-slate-200 h-52 lg:h-60 relative bg-slate-100">
            {!imageFailed ? (
              <img
                src="/src/assets/images/focus_calm_workspace_1796354162589.jpg"
                alt="Không gian làm việc tối giản giúp tập trung sâu"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-500 text-sm">
                Không gian làm việc tập trung TIME MASTER
              </div>
            )}
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-8 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setLocalError(null);
                }}
                className={`flex-1 py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setLocalError(null);
                }}
                className={`flex-1 py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng ký tài khoản
              </button>
            </div>

            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                {mode === 'login' ? 'Chào mừng trở lại' : 'Bắt đầu hành trình kỷ luật'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {mode === 'login'
                  ? 'Đăng nhập để truy cập công việc, lịch trình và nhật ký cá nhân của bạn.'
                  : 'Tạo tài khoản riêng để lưu trữ đồng bộ dữ liệu thời gian cá nhân.'}
              </p>
            </div>

            {displayError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm"
              >
                {displayError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                    Họ và tên
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ví dụ: Nguyễn Minh Anh"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    required
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ban@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Mật khẩu
                </label>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  required
                />
              </div>

              {mode === 'register' && (
                <label className="flex items-start gap-2.5 text-sm text-slate-600 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={includeSampleData}
                    onChange={(e) => setIncludeSampleData(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Khởi tạo kèm dữ liệu mẫu (công việc, lịch, thói quen, mục tiêu) để trải nghiệm ngay</span>
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-xs text-slate-400">hoặc</span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <button
              type="button"
              onClick={loginDemo}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-indigo-600" />
              <span>Trải nghiệm ngay với tài khoản mẫu</span>
            </button>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Mỗi tài khoản được tách biệt dữ liệu hoàn toàn và mã hóa phiên làm việc.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
