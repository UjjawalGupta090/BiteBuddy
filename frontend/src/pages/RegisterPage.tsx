import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { customerAuthAPI, staffAuthAPI } from '../lib/api';

type RegisterType = 'customer' | 'staff';

interface PasswordStrength {
  hasMinLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

function checkPassword(password: string): PasswordStrength {
  return {
    hasMinLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[!@#$%^&*(),.?":{}|<>]/.test(password),
  };
}

function RequirementRow({ met, text }: { met: boolean; text: string }) {
  return (
    <div className={`flex items-center gap-2 text-xs transition-colors ${met ? 'text-green-400' : 'text-gray-500'}`}>
      <span className={`inline-flex w-4 h-4 rounded-full items-center justify-center text-xs font-bold border ${met ? 'border-green-500 bg-green-500/20 text-green-400' : 'border-gray-600 bg-transparent text-gray-600'}`}>
        {met ? '✓' : '·'}
      </span>
      {text}
    </div>
  );
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [registerType, setRegisterType] = useState<RegisterType>('customer');
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    role: 'Waiter',
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | string[]>('');
  const [passwordTouched, setPasswordTouched] = useState(false);

  const strength = checkPassword(formData.password);
  const allMet = Object.values(strength).every(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (!allMet) {
      setError('Please meet all password requirements below');
      return;
    }

    setIsLoading(true);

    try {
      const response = registerType === 'customer'
        ? await customerAuthAPI.register({
            full_name: formData.full_name,
            email: formData.email,
            password: formData.password,
            mobile: formData.mobile || undefined,
          })
        : await staffAuthAPI.register({
            full_name: formData.full_name,
            email: formData.email,
            password: formData.password,
            role: formData.role,
          });

      const { user, accessToken, refreshToken } = response.data.data;
      const userType = registerType === 'customer' ? 'customer' : 'staff';
      setAuth(user, accessToken, refreshToken, userType);
      navigate('/');
    } catch (err: any) {
      const backendError = err.response?.data?.error;
      if (backendError?.details && Array.isArray(backendError.details)) {
        setError(backendError.details);
      } else {
        setError(
          backendError?.message ||
          err.response?.data?.message ||
          'Registration failed. Please try again.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const getRegisterTitle = () => {
    return registerType === 'customer'
      ? { title: 'Customer Sign Up', subtitle: 'Create your account to order food', icon: '🍕' }
      : { title: 'Staff Registration', subtitle: 'Create a BiteBuddy staff account', icon: '👨‍🍳' };
  };

  const registerInfo = getRegisterTitle();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-orange-500 to-red-600 text-white text-2xl font-black shadow-lg shadow-orange-500/30 mb-4">
            {registerInfo.icon}
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">{registerInfo.title}</h1>
          <p className="text-gray-400 mt-1 text-sm">{registerInfo.subtitle}</p>
        </div>

        {/* Register Type Selector */}
        <div className="mb-6 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-2">
          <div className="grid grid-cols-2 gap-2">
            {[
              { type: 'customer' as RegisterType, label: 'Customer', icon: '👤' },
              { type: 'staff' as RegisterType, label: 'Staff', icon: '👨‍🍳' },
            ].map((option) => (
              <button
                key={option.type}
                type="button"
                onClick={() => {
                  setRegisterType(option.type);
                  setFormData({ full_name: '', email: '', mobile: '', password: '', confirmPassword: '', role: 'Waiter' });
                  setError('');
                  setPasswordTouched(false);
                }}
                className={`py-3 px-4 rounded-xl font-semibold text-sm transition-all ${
                  registerType === option.type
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
          {/* Error display */}
          {error && (
            <div className="mb-6 p-4 bg-red-500/15 border border-red-500/30 rounded-2xl">
              {Array.isArray(error) ? (
                <ul className="text-red-300 text-sm space-y-1 list-disc list-inside">
                  {error.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              ) : (
                <p className="text-red-300 text-sm">{error}</p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Full Name */}
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Full Name *</label>
              <input
                type="text"
                required
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 transition-all"
                placeholder="e.g. John Doe"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Email *</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 transition-all"
                placeholder="staff@restaurant.com"
              />
            </div>

            {/* Mobile (Customer only) */}
            {registerType === 'customer' && (
              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">Mobile (Optional)</label>
                <input
                  type="tel"
                  value={formData.mobile}
                  onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 transition-all"
                  placeholder="+1234567890"
                />
              </div>
            )}

            {/* Role (Staff only) */}
            {registerType === 'staff' && (
              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">Role *</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                  className="w-full px-4 py-3 bg-slate-900 border border-white/10 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 transition-all"
                >
                  <option value="Waiter" className="bg-slate-900">Waiter</option>
                  <option value="Chef" className="bg-slate-900">Chef</option>
                  <option value="Manager" className="bg-slate-900">Manager</option>
                  <option value="Admin" className="bg-slate-900">Admin</option>
                </select>
              </div>
            )}

            {/* Password */}
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Password *</label>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
                  setPasswordTouched(true);
                }}
                className={`w-full px-4 py-3 bg-white/5 border rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 transition-all ${
                  passwordTouched && !allMet
                    ? 'border-red-500/50 focus:ring-red-500/50 focus:border-red-500'
                    : allMet && formData.password
                    ? 'border-green-500/50 focus:ring-green-500/50 focus:border-green-500'
                    : 'border-white/10 focus:ring-orange-500/50 focus:border-orange-500'
                }`}
                placeholder="••••••••"
              />

              {/* Password requirements */}
              {passwordTouched && (
                <div className="mt-3 p-3 bg-white/5 rounded-xl space-y-1.5">
                  <RequirementRow met={strength.hasMinLength} text="At least 8 characters" />
                  <RequirementRow met={strength.hasUppercase} text="One uppercase letter (A-Z)" />
                  <RequirementRow met={strength.hasLowercase} text="One lowercase letter (a-z)" />
                  <RequirementRow met={strength.hasNumber} text="One number (0-9)" />
                  <RequirementRow met={strength.hasSpecial} text='One special character (!@#$%^&*)' />
                </div>
              )}
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block text-sm font-semibold text-gray-300 mb-2">Confirm Password *</label>
              <input
                type="password"
                required
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                className={`w-full px-4 py-3 bg-white/5 border rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 transition-all ${
                  formData.confirmPassword && formData.password !== formData.confirmPassword
                    ? 'border-red-500/50 focus:ring-red-500/50'
                    : formData.confirmPassword && formData.password === formData.confirmPassword
                    ? 'border-green-500/50 focus:ring-green-500/50'
                    : 'border-white/10 focus:ring-orange-500/50 focus:border-orange-500'
                }`}
                placeholder="••••••••"
              />
              {formData.confirmPassword && formData.password !== formData.confirmPassword && (
                <p className="text-red-400 text-xs mt-1">Passwords do not match</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 px-6 bg-gradient-to-r from-orange-500 to-red-600 hover:from-orange-600 hover:to-red-700 text-white font-bold rounded-xl shadow-lg transition-all transform hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
            >
              {isLoading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  Creating Account...
                </span>
              ) : (
                registerType === 'customer' ? 'Create Account' : 'Create Staff Account'
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-gray-500 text-sm">
              {registerType === 'customer' ? 'Already have an account?' : 'Already registered?'}{' '}
              <Link to="/login" className="text-orange-400 hover:text-orange-300 font-medium transition-colors">
                Login here
              </Link>
            </p>
          </div>

          <div className="mt-4 pt-4 border-t border-white/10 text-center">
            <p className="text-gray-600 text-xs">
              👋 Are you a dine-in guest?{' '}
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
