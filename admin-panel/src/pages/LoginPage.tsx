import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { staffAuthAPI } from '../lib/api';

export default function LoginPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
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
      const response = await staffAuthAPI.login(formData.email, formData.password);
      const { user, accessToken, refreshToken } = response.data.data;
      
      setAuth(user, accessToken, refreshToken);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Login failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = (role: string) => {
    if (role === 'admin') {
      setFormData({ email: 'admin@bitebuddy.com', password: 'Admin@123' });
    } else if (role === 'manager') {
      setFormData({ email: 'manager@bitebuddy.com', password: 'Manager@123' });
    } else if (role === 'waiter') {
      setFormData({ email: 'waiter@bitebuddy.com', password: 'Waiter@123' });
    } else if (role === 'chef') {
      setFormData({ email: 'chef@bitebuddy.com', password: 'Chef@123' });
    } else if (role === 'delivery') {
      setFormData({ email: 'delivery@bitebuddy.com', password: 'Delivery@123' });
    } else if (role === 'reception') {
      setFormData({ email: 'reception@bitebuddy.com', password: 'Reception@123' });
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
      <div className="bg-white p-8 rounded-xl shadow-lg w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-blue-600">BiteBuddy</h1>
          <p className="text-gray-500 mt-2">Universal Staff Portal</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 rounded-lg text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition disabled:bg-gray-400"
          >
            {isLoading ? 'Logging in...' : 'Login'}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-gray-200">
          <p className="text-sm text-gray-500 mb-3 text-center font-medium">Demo Accounts:</p>
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => fillDemo('admin')} className="py-1.5 bg-blue-50 text-blue-600 text-xs font-semibold rounded hover:bg-blue-100 transition">
              Admin
            </button>
            <button onClick={() => fillDemo('manager')} className="py-1.5 bg-green-50 text-green-600 text-xs font-semibold rounded hover:bg-green-100 transition">
              Manager
            </button>
            <button onClick={() => fillDemo('waiter')} className="py-1.5 bg-yellow-50 text-yellow-700 text-xs font-semibold rounded hover:bg-yellow-100 transition">
              Waiter
            </button>
            <button onClick={() => fillDemo('chef')} className="py-1.5 bg-purple-50 text-purple-600 text-xs font-semibold rounded hover:bg-purple-100 transition">
              Chef
            </button>
            <button onClick={() => fillDemo('delivery')} className="py-1.5 bg-orange-50 text-orange-700 text-xs font-semibold rounded hover:bg-orange-100 transition">
              Delivery
            </button>
            <button onClick={() => fillDemo('reception')} className="py-1.5 bg-pink-50 text-pink-600 text-xs font-semibold rounded hover:bg-pink-100 transition">
              Reception
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

 
