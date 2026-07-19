import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { customerAuthAPI, staffAuthAPI } from '../lib/api';

type LoginType = 'user' | 'staff' | 'admin';

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [loginType, setLoginType] = useState<LoginType>('user');
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      // Use appropriate API based on login type
      const response = loginType === 'user'
        ? await customerAuthAPI.login(formData.email, formData.password)
        : await staffAuthAPI.login(formData.email, formData.password);
      
      const { user, accessToken, refreshToken } = response.data.data;
      
      // Set user type based on login type
      const userType = loginType === 'user' ? 'customer' : 'staff';
      setAuth(user, accessToken, refreshToken, userType);
      
      const redirect = searchParams.get('redirect') || '/';
      navigate(redirect);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = (role: string) => {
    if (role === 'admin') {
      setFormData({ email: 'admin@bitebuddy.com', password: 'Admin@123' });
    } else if (role === 'chef') {
      setFormData({ email: 'chef@bitebuddy.com', password: 'Chef@1234' });
    }
  };

  const getLoginTitle = () => {
    switch (loginType) {
      case 'admin':
        return { title: 'Admin Login', subtitle: 'Admin Bulk Order Portal', icon: '👨‍💼' };
      case 'staff':
        return { title: 'Staff Login', subtitle: 'Restaurant Staff Portal', icon: '👨‍🍳' };
      case 'user':
        return { title: 'Customer Login', subtitle: 'Order Food Online', icon: '🍕' };
    }
  };

  const loginInfo = getLoginTitle();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-orange-500 to-red-600 text-white text-2xl font-black shadow-lg shadow-orange-500/30 mb-4">
            {loginInfo.icon}
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">{loginInfo.title}</h1>
          <p className="text-gray-400 mt-1 text-sm">{loginInfo.subtitle}</p>
        </div>

        {/* Login Type Selector - Capsule Buttons */}
        <div className="mb-6 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-2">
          <div className="grid grid-cols-3 gap-2">
            {[
              { type: 'user' as LoginType, label: 'Customer', icon: '👤' },
              { type: 'staff' as LoginType, label: 'Staff', icon: '👨‍🍳' },
              { type: 'admin' as LoginType, label: 'Admin', icon: '👨‍💼' },
            ].map((option) => (
              <button
                key={option.type}
                type="button"
                onClick={() => {
                  setLoginType(option.type);
                  setFormData({ email: '', password: '' });
                  setError('');
                }}
                className={`py-3 px-4 rounded-xl font-semibold text-sm transition-all ${
                  loginType === option.type
                    ? 'bg-gradient-to-r from-orange-500 to-red-600 text-white shadow-lg shadow-orange-500/25'
                    : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-gray-300'
                }`}
              >
                <div className="flex flex-col items-center gap-1">
                  <span className="text-lg">{option.icon}</span>
                  <span>{option.label}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
          {error && (
            <div className="mb-6 p-4 bg-red-500/15 border border-red-500/30 rounded-2xl">
              <p className="text-red-300 text-sm">{error}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Email</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 transition-all"
                placeholder={
                  loginType === 'user'
                    ? 'customer@example.com'
                    : loginType === 'staff'
                    ? 'staff@restaurant.com'
                    : 'admin@restaurant.com'
                }
                autoComplete="email"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Password</label>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 transition-all"
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 px-6 bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white font-bold rounded-xl shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  Logging in...
                </span>
              ) : (
                loginType === 'user' ? 'Login to Order' : 'Login to Portal'
              )}
            </button>
          </form>

          {/* Demo Credentials - Only for Admin/Staff */}
          {loginType !== 'user' && (
            <div className="mt-4 pt-4 border-t border-white/10">
              <p className="text-gray-500 text-xs text-center mb-2">
                {loginType === 'admin' ? 'Admin Demo Access:' : 'Staff Demo Access:'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo(loginType)}
                  className="w-full py-2 px-3 bg-purple-600/20 border border-purple-500/30 hover:bg-purple-600/30 text-purple-300 text-xs font-medium rounded-lg transition-colors"
                >
                  {loginType === 'admin' ? '👨‍💼 Admin Demo' : '👨‍🍳 Staff Demo'}
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 text-center">
            <p className="text-gray-600 text-xs">
              {loginType === 'user' ? "Don't have an account? " : 'New staff member? '}
              <Link to="/register" className="text-orange-400 hover:text-orange-300 font-medium transition-colors">
                {loginType === 'user' ? 'Sign up' : 'Create account'}
              </Link>
            </p>
          </div>

          <div className="mt-4 pt-4 border-t border-white/10 text-center">
            <p className="text-gray-600 text-xs">
              👋 Dine-in guest?{' '}
              <Link to="/lobby" className="text-orange-400 hover:text-orange-300 font-medium">
                Check in here
              </Link>{' '}
              — no account needed!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

 
