import React, { useState } from 'react';
import { useAuthStore } from '../store/authStore';
import axios from 'axios';

export default function LoginPage() {
  const setAuth = useAuthStore((state) => state.setAuth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await axios.post('/api/v1/auth/staff/login', {
        email,
        password,
      });

      const { user, accessToken, refreshToken } = response.data.data;

      // Restrict to Chef accounts only
      if (user.role.toLowerCase() !== 'chef') {
        setError('Access Denied: Only Chef accounts can launch the Kitchen Display System (KDS).');
        setIsLoading(false);
        return;
      }

      setAuth(user, accessToken, refreshToken);
    } catch (err: any) {
      setError(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        'Authentication failed. Please check your credentials.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoLogin = () => {
    setEmail('chef@bitebuddy.com');
    setPassword('Chef@123');
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 bg-[#071612] overflow-hidden font-lora">
      {/* Decorative culinary background blobs */}
      <div className="absolute top-[-20%] left-[-20%] w-[60%] h-[60%] rounded-full bg-[#004D36]/30 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-20%] w-[60%] h-[60%] rounded-full bg-[#C5A880]/15 blur-[120px] pointer-events-none" />

      {/* Main Glassmorphic Card */}
      <div className="relative w-full max-w-md bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-[32px] p-8 md:p-10 shadow-[0_32px_64px_-16px_rgba(0,0,0,0.8)] z-10 animate-fade-in">
        
        {/* Logo and Badge */}
        <div className="text-center mb-8 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#004D36]/40 border border-[#004D36] text-[11px] font-outfit font-bold tracking-widest text-[#54d4ac] uppercase">
            <span>👨‍🍳</span> Kitchen Control
          </div>
          <h1 className="text-4xl font-outfit font-black tracking-tight text-white">
            Bite<span className="text-[#C5A880]">Buddy</span>
          </h1>
          <p className="text-gray-400 text-xs font-light">
            Kitchen Display System (KDS) Portal
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-200 text-xs font-outfit leading-relaxed flex items-start gap-2.5">
            <span className="text-sm mt-0.5">⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5 text-left">
            <label className="block text-xs font-outfit font-bold text-gray-300 uppercase tracking-wider">
              Chef Email
            </label>
            <div className="relative">
              <input
                type="email"
                required
                placeholder="chef@bitebuddy.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-5 py-3.5 bg-white/[0.04] border border-white/10 rounded-2xl text-white placeholder-gray-500 font-sans text-sm focus:ring-2 focus:ring-[#004D36] focus:border-transparent focus:outline-none transition-all duration-300"
              />
            </div>
          </div>

          <div className="space-y-1.5 text-left">
            <label className="block text-xs font-outfit font-bold text-gray-300 uppercase tracking-wider">
              Password
            </label>
            <div className="relative">
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-5 py-3.5 bg-white/[0.04] border border-white/10 rounded-2xl text-white placeholder-gray-500 font-sans text-sm focus:ring-2 focus:ring-[#004D36] focus:border-transparent focus:outline-none transition-all duration-300"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-4 mt-2 bg-[#004D36] hover:bg-[#096d4f] text-white font-outfit font-bold text-sm rounded-2xl shadow-[0_12px_24px_-8px_rgba(0,77,54,0.5)] active:scale-[0.98] transition-all duration-300 disabled:bg-gray-700 disabled:text-gray-400 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Launching Dashboard...
              </span>
            ) : (
              'Launch KDS Dashboard'
            )}
          </button>
        </form>

        {/* Demo Fast Login Area */}
        <div className="mt-8 pt-6 border-t border-white/5 text-center">
          <p className="text-[11px] font-outfit font-bold uppercase tracking-wider text-gray-500 mb-3">
            Fast Access (Demo Chef Account)
          </p>
          <button
            type="button"
            onClick={handleDemoLogin}
            className="px-4 py-2 bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 hover:border-white/10 text-[#C5A880] text-xs font-outfit font-semibold rounded-xl transition-all duration-300"
          >
            Auto-Fill Credentials
          </button>
        </div>
      </div>
    </div>
  );
}
