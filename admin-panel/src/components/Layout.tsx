import { useEffect, useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, ShoppingBag, Calendar, Settings, LogOut, Package, UserCheck, Utensils, X, Bell, ShieldAlert } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { io } from 'socket.io-client';

interface StaffNotification {
  id: string;
  message: string;
  sender: string;
  timestamp: string;
}

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);

  useEffect(() => {
    if (!user) return;
    
    // Connect to /notifications namespace
    const socket = io('http://localhost:3000/notifications', {
      transports: ['websocket'],
      withCredentials: true
    });

    socket.on('connect', () => {
      console.log('Connected to staff notifications socket');
      // Register staff role and ID
      socket.emit('register:staff', { role: user.role, staffId: user.id });
    });

    socket.on('staff:ping', (data: StaffNotification) => {
      console.log('Received staff ping:', data);
      setNotifications((prev) => [data, ...prev]);
    });

    return () => {
      socket.disconnect();
    };
  }, [user]);

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { name: 'Menu', href: '/menu', icon: Utensils },
    { name: 'Sessions', href: '/sessions', icon: UserCheck },
    { name: 'Bulk Order', href: '/bulk-order', icon: Package },
    { name: 'Customers', href: '/customers', icon: Users },
    { name: 'Orders', href: '/orders', icon: ShoppingBag },
    { name: 'Reservations', href: '/reservations', icon: Calendar },
    { name: 'Complaints', href: '/complaints', icon: ShieldAlert },
    { name: 'Settings', href: '/settings', icon: Settings },
  ];

  const isStaff = ['Waiter', 'Reception', 'Delivery Person', 'Chef'].includes(user?.role || '');
  const filteredNavigation = navigation.filter(item => {
    if (isStaff) {
      return item.name === 'Dashboard';
    }
    return true;
  });

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="fixed inset-y-0 left-0 w-64 bg-white shadow-lg">
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-center h-16 bg-blue-600">
            <h1 className="text-2xl font-bold text-white">BiteBuddy Admin</h1>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 space-y-2">
            {filteredNavigation.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  to={item.href}
                  className={`flex items-center px-4 py-3 rounded-lg transition ${
                    isActive(item.href)
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <Icon className="w-5 h-5 mr-3" />
                  <span className="font-medium">{item.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Logout */}
          <div className="p-4 border-t">
            <button 
              onClick={handleLogout}
              className="flex items-center w-full px-4 py-3 text-gray-700 rounded-lg hover:bg-gray-50 transition"
            >
              <LogOut className="w-5 h-5 mr-3" />
              <span className="font-medium">Logout</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="ml-64">
        {/* Header */}
        <header className="bg-white shadow-sm">
          <div className="px-8 py-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-800">
                {navigation.find((item) => isActive(item.href))?.name || 'Admin Panel'}
              </h2>
              <div className="flex items-center space-x-4">
                <span className="text-sm text-gray-600">
                  {user?.full_name || 'Admin User'} ({user?.role})
                </span>
                <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold">
                  {user?.full_name?.charAt(0).toUpperCase() || 'A'}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-8">
          <Outlet />
        </main>
      </div>

      {/* Floating Notifications Overlay */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full">
        {notifications.map((notif) => (
          <div
            key={notif.id}
            className="bg-white border-l-4 border-blue-600 rounded-lg shadow-xl p-4 flex items-start space-x-3 transition-all duration-300 animate-bounce-short"
          >
            <div className="bg-blue-100 p-2 rounded-full text-blue-600 flex-shrink-0">
              <Bell className="w-5 h-5 animate-pulse" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-start">
                <p className="text-sm font-semibold text-gray-900">{notif.sender}</p>
                <button
                  onClick={() => setNotifications((prev) => prev.filter((n) => n.id !== notif.id))}
                  className="text-gray-400 hover:text-gray-600 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-gray-700 mt-1 whitespace-pre-wrap">{notif.message}</p>
              <p className="text-xs text-gray-400 mt-1">
                {new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

 
