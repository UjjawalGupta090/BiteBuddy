import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  TrendingUp, Users, ShoppingBag, DollarSign, Calendar, Star, QrCode, RefreshCcw, Printer,
  Clock, MapPin, Phone, UserCheck, CheckCircle, Navigation, Timer, ExternalLink, Utensils,
  ClipboardList
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { adminAPI, staffAuthAPI } from '../lib/api';
import { useAuthStore } from '../store/authStore';

// Entrance QR Panel
function EntranceQRPanel() {
  const [customUrl, setCustomUrl] = useState(() => localStorage.getItem('entrance_lobby_url') || '');
  const [qrData, setQrData] = useState<{ qrDataUrl: string; lobbyUrl: string; instructions: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchQR = async (urlToFetch?: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await adminAPI.getEntranceQR(urlToFetch);
      setQrData(res.data.data);
      if (!urlToFetch) {
        setCustomUrl((prev) => prev || res.data.data.lobbyUrl);
      }
    } catch {
      setError('Failed to load entrance QR. Is the backend running?');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQR(customUrl || undefined);
  }, []);

  const handleSaveAndApply = () => {
    if (customUrl.trim()) {
      localStorage.setItem('entrance_lobby_url', customUrl.trim());
      fetchQR(customUrl.trim());
    }
  };

  const handleResetToDefault = () => {
    localStorage.removeItem('entrance_lobby_url');
    setCustomUrl('');
    fetchQR(undefined);
  };

  const handlePrint = () => {
    if (!qrData) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`
      <html><head><title>BiteBuddy Entrance QR</title>
      <style>
        body { font-family: Arial, sans-serif; text-align: center; padding: 40px; }
        h1 { font-size: 28px; margin-bottom: 8px; color: #ea580c; }
        p { color: #666; margin-bottom: 20px; font-size: 14px; }
        img { display: block; margin: 0 auto 20px; border: 4px solid #000; border-radius: 12px; }
        .url { font-size: 12px; color: #888; word-break: break-all; }
      </style>
      </head><body>
        <h1>🍽️ BiteBuddy</h1>
        <p>Scan to check in, select your table, and order!</p>
        <img src="${qrData.qrDataUrl}" width="280" height="280" />
        <p class="url">${qrData.lobbyUrl}</p>
      </body></html>
    `);
    w.document.close();
    w.print();
  };

  return (
    <div className="bg-gradient-to-br from-orange-50 to-red-50 border-2 border-orange-200 rounded-xl p-6 shadow-md">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center">
            <QrCode className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-800">Entrance QR Code</h3>
            <p className="text-xs text-gray-500">Place at restaurant entrance for guests to scan</p>
          </div>
        </div>
        <button
          onClick={() => fetchQR(customUrl || undefined)}
          className="p-2 text-gray-500 hover:text-orange-600 hover:bg-orange-100 rounded-lg transition-colors"
          title="Refresh QR"
        >
          <RefreshCcw className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full" />
        </div>
      ) : error ? (
        <div className="text-red-500 text-sm text-center py-4">{error}</div>
      ) : qrData ? (
        <div className="flex flex-col md:flex-row items-center gap-6">
          <div className="bg-white p-3 rounded-xl border border-orange-200 shadow-sm">
            <img
              src={qrData.qrDataUrl}
              alt="Entrance QR Code"
              className="w-40 h-40"
            />
          </div>
          <div className="flex-1 space-y-3 w-full">
            <div>
              <label htmlFor="lobbyUrlInput" className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                Lobby URL (Editable for production deployment)
              </label>
              <div className="flex gap-2">
                <input
                  id="lobbyUrlInput"
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  className="flex-1 text-sm font-mono text-orange-700 bg-white border border-orange-200 px-3 py-2 rounded-lg outline-none focus:ring-2 focus:ring-orange-500"
                  placeholder="http://localhost:5173/lobby"
                />
                <button
                  onClick={handleSaveAndApply}
                  className="px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                  title="Apply changes & save"
                >
                  Apply
                </button>
                <button
                  onClick={handleResetToDefault}
                  className="px-3 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                  title="Reset to default URL"
                >
                  Reset
                </button>
              </div>
            </div>
            <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-xs text-yellow-800">
                <strong>📌 Instructions:</strong> {qrData.instructions}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handlePrint}
                className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                <Printer className="w-4 h-4" />
                Print QR
              </button>
              <a
                href={qrData.lobbyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-4 py-2 bg-white border border-orange-300 hover:bg-orange-50 text-orange-700 text-sm font-semibold rounded-lg transition-colors"
              >
                Test QR →
              </a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// Live Table Status Panel
function TableStatusPanel() {
  const { data: tables, isLoading } = useQuery({
    queryKey: ['admin-tables'],
    queryFn: async () => {
      const res = await adminAPI.getTables();
      return res.data?.data || res.data || [];
    },
    refetchInterval: 10000,
  });

  const statusColors: Record<string, string> = {
    available: 'bg-green-100 border-green-300 text-green-700',
    in_use: 'bg-red-100 border-red-300 text-red-700',
    reserved: 'bg-yellow-100 border-yellow-300 text-yellow-700',
  };

  return (
    <div className="bg-white rounded-xl shadow-md p-6">
      <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
        <span className="w-3 h-3 bg-green-500 rounded-full animate-pulse" />
        Live Table Status
      </h3>
      {isLoading ? (
        <p className="text-gray-500 text-sm">Loading tables...</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {(tables || []).map((t: any) => (
            <div
              key={t.id || t.table_number}
              className={`border rounded-lg p-2 text-center text-xs font-bold ${statusColors[t.status] || statusColors.available}`}
            >
              <div className="text-sm">T{t.table_number}</div>
              <div className="opacity-70">{t.capacity}👤</div>
              <div className="capitalize mt-0.5">{t.status === 'in_use' ? '🔴 In Use' : t.status === 'reserved' ? '🟡 Reserved' : '🟢 Free'}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AdminDashboard() {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'Admin';

  const [pingRole, setPingRole] = useState('all');
  const [pingMessage, setPingMessage] = useState('');
  const [pingSending, setPingSending] = useState(false);

  const handlePingStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pingMessage.trim()) return;

    setPingSending(true);
    try {
      await adminAPI.pingStaff({ role: pingRole, message: pingMessage });
      alert('Alert message broadcasted successfully!');
      setPingMessage('');
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Failed to send broadcast alert.');
    } finally {
      setPingSending(false);
    }
  };

  // Fetch real dashboard stats
  const { data: stats } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const res = await adminAPI.getDashboardStats();
      return res.data.data;
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Fetch revenue trend
  const { data: revenueTrend } = useQuery({
    queryKey: ['revenue-trend'],
    queryFn: async () => {
      const res = await adminAPI.getRevenueTrend();
      return res.data.data;
    },
  });

  // Fetch weekly orders
  const { data: weeklyOrders } = useQuery({
    queryKey: ['weekly-orders'],
    queryFn: async () => {
      const res = await adminAPI.getWeeklyOrders();
      return res.data.data;
    },
  });

  const statCards = [
    { 
      title: 'Total Revenue', 
      value: `₹${((stats?.totalRevenue || 0) / 10000000).toFixed(2)}Cr`, 
      change: '+12.5%', 
      icon: DollarSign, 
      color: 'bg-green-500' 
    },
    { 
      title: 'Total Customers', 
      value: stats?.totalCustomers?.toLocaleString() || '0', 
      change: '+8.2%', 
      icon: Users, 
      color: 'bg-blue-500' 
    },
    { 
      title: 'Total Orders', 
      value: stats?.totalOrders?.toLocaleString() || '0', 
      change: '+15.3%', 
      icon: ShoppingBag, 
      color: 'bg-purple-500' 
    },
    { 
      title: 'Avg Order Value', 
      value: `₹${Math.round(stats?.avgOrderValue || 0).toLocaleString()}`, 
      change: '+5.1%', 
      icon: TrendingUp, 
      color: 'bg-orange-500' 
    },
    { 
      title: "Today's Orders", 
      value: stats?.todayOrders?.toString() || '0', 
      change: '+23.1%', 
      icon: ShoppingBag, 
      color: 'bg-indigo-500' 
    },
    { 
      title: 'Active Reservations', 
      value: stats?.activeReservations?.toString() || '0', 
      change: '+10.5%', 
      icon: Calendar, 
      color: 'bg-pink-500' 
    },
    { 
      title: 'Average Rating', 
      value: stats?.avgRating?.toFixed(1) || '0.0', 
      change: '+0.3', 
      icon: Star, 
      color: 'bg-yellow-500' 
    },
    { 
      title: 'New Customers Today', 
      value: stats?.newCustomersToday?.toString() || '0', 
      change: '+18.2%', 
      icon: Users, 
      color: 'bg-teal-500' 
    },
  ];

  return (
    <div className="space-y-8">
      {/* Upper Grid - QR Panel & Attendance Desk */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2">
          <EntranceQRPanel />
        </div>
        <div className="lg:col-span-1">
          <AttendanceDeskPanel />
        </div>
      </div>

      {/* === LIVE TABLE STATUS === */}
      <TableStatusPanel />

      {/* Stats Grid - Admin Only */}
      {isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {statCards.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <div
                key={index}
                className="bg-white rounded-lg shadow-md p-6 card-hover stat-card"
                style={{ animationDelay: `${index * 0.1}s` }}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className={`${stat.color} p-3 rounded-lg`}>
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                  <span className="text-sm font-semibold text-green-600">{stat.change}</span>
                </div>
                <h3 className="text-gray-600 text-sm font-medium mb-1">{stat.title}</h3>
                <p className="text-3xl font-bold text-gray-800">{stat.value}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* Charts - Admin Only */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Revenue Trend (₹Cr)</h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={revenueTrend || []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(value: any) => `₹${(value / 10000000).toFixed(2)}Cr`} />
                <Line type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Weekly Orders</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={weeklyOrders || []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="orders" fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* === PING STAFF ALERT DESK === */}
      <div className="bg-white rounded-xl shadow-md p-6 mt-6">
        <h3 className="text-lg font-bold text-gray-800 mb-2 flex items-center gap-2">
          <Navigation className="w-5 h-5 text-blue-600 animate-bounce" />
          Ping Staff Alert Desk
        </h3>
        <p className="text-sm text-gray-500 mb-6">
          Broadcast instant real-time notification alerts to staff members based on their role/designation or all logged-in personnel.
        </p>

        <form onSubmit={handlePingStaff} className="space-y-4 max-w-xl">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Target Designation</label>
              <select
                value={pingRole}
                onChange={(e) => setPingRole(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm bg-white"
              >
                <option value="all">All Staff</option>
                <option value="Chef">Chefs</option>
                <option value="Waiter">Waiters</option>
                <option value="Reception">Receptionists</option>
                <option value="Delivery Person">Delivery Persons</option>
                <option value="Manager">Managers</option>
              </select>
            </div>
            
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Alert Message</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={pingMessage}
                  onChange={(e) => setPingMessage(e.target.value)}
                  placeholder="e.g. Please check order #1002 immediately"
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
                />
                <button
                  type="submit"
                  disabled={pingSending}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-lg transition-colors disabled:bg-blue-400 font-medium"
                >
                  {pingSending ? 'Sending...' : 'Broadcast'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

    </div>
  );
}

function AttendanceDeskPanel() {
  const [attendance, setAttendance] = useState<any>(null);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchAttendance = async () => {
    setLoadingAttendance(true);
    try {
      const attRes = await staffAuthAPI.getAttendanceStatus();
      setAttendance(attRes.data.data);
    } catch (err) {
      console.error('Failed to load attendance:', err);
    } finally {
      setLoadingAttendance(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, []);

  const handleClockIn = async () => {
    setActionLoading(true);
    try {
      await staffAuthAPI.clockIn();
      await fetchAttendance();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Clock-in failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleClockOut = async () => {
    setActionLoading(true);
    try {
      await staffAuthAPI.clockOut();
      await fetchAttendance();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Clock-out failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const formatTime = (isoString: string) => {
    if (!isoString) return 'N/A';
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (isoString: string) => {
    if (!isoString) return 'N/A';
    return new Date(isoString).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6 flex flex-col justify-between h-full">
      <div>
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-800">Attendance Desk</h3>
              <p className="text-xs text-gray-400">Clock in and clock out of your shift</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${attendance?.isClockedIn ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-xs font-semibold text-gray-600">
              {attendance?.isClockedIn ? 'On Shift' : 'Off Shift'}
            </span>
          </div>
        </div>

        <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 mb-6">
          {attendance?.isClockedIn ? (
            <div>
              <p className="text-xs text-gray-500 font-semibold uppercase tracking-wider">Clocked In At</p>
              <p className="text-xl font-bold text-gray-800 mt-1">
                {formatTime(attendance?.currentRecord?.clock_in)}
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                {formatDate(attendance?.currentRecord?.clock_in)}
              </p>
            </div>
          ) : (
            <div className="text-center py-2 text-gray-500">
              <p className="text-sm font-semibold">Not currently clocked in.</p>
              <p className="text-xs mt-1">Please clock in to start receiving assignments.</p>
            </div>
          )}
        </div>

        <button
          onClick={attendance?.isClockedIn ? handleClockOut : handleClockIn}
          disabled={actionLoading || loadingAttendance}
          className={`w-full py-3.5 rounded-xl font-bold transition shadow-md flex items-center justify-center gap-2 ${
            attendance?.isClockedIn
              ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-200'
              : 'bg-green-600 hover:bg-green-700 text-white shadow-green-200'
          }`}
        >
          {actionLoading ? 'Updating Status...' : (attendance?.isClockedIn ? 'Clock Out' : 'Clock In')}
        </button>
      </div>

      <div className="mt-6 border-t pt-4">
        <h4 className="text-xs uppercase tracking-wider font-bold text-gray-500 mb-3">Recent Shifts</h4>
        {loadingAttendance ? (
          <p className="text-xs text-gray-400">Loading history...</p>
        ) : attendance?.history && attendance.history.length > 0 ? (
          <div className="space-y-2 overflow-y-auto max-h-28 pr-1">
            {attendance.history.map((record: any, idx: number) => (
              <div key={idx} className="flex justify-between items-center text-xs p-2 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors border border-gray-100/50">
                <span className="font-semibold text-gray-600">{formatDate(record.clock_in)}</span>
                <div className="space-x-2 text-gray-500 flex items-center">
                  <span>In: <strong className="text-gray-700">{formatTime(record.clock_in)}</strong></span>
                  <span className="mx-1">•</span>
                  <span>Out: <strong className="text-gray-700">{record.clock_out ? formatTime(record.clock_out) : '---'}</strong></span>
                  {record.attendance_status && (
                    <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                      record.attendance_status === 'Full Day' 
                        ? 'bg-green-100 text-green-800' 
                        : record.attendance_status === 'Half Day' 
                        ? 'bg-yellow-100 text-yellow-800' 
                        : 'bg-blue-100 text-blue-800'
                    }`}>
                      {record.attendance_status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-400 text-center py-2">No shift history found.</p>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const isAdminOrManager = ['Admin', 'Manager'].includes(user?.role || '');

  if (isAdminOrManager) {
    return <AdminDashboard />;
  }
  return <StaffDashboard />;
}

function StaffDashboard() {
  const user = useAuthStore((state) => state.user);
  const [profile, setProfile] = useState<any>(null);
  const [activeSessions, setActiveSessions] = useState<any[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [orders, setOrders] = useState<any[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [deliveryTab, setDeliveryTab] = useState<'available' | 'active'>('available');
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);
  
  // Reception-specific states
  const [receptionTables, setReceptionTables] = useState<any[]>([]);
  const [loadingTables, setLoadingTables] = useState(false);
  const [receptionReservations, setReceptionReservations] = useState<any[]>([]);
  const [loadingReservations, setLoadingReservations] = useState(false);

  // Waiter-specific pickup tasks
  const [pickupTasks, setPickupTasks] = useState<any[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  const fetchProfile = async () => {
    try {
      const profRes = await staffAuthAPI.getProfile();
      setProfile(profRes.data.data);
    } catch (err) {
      console.error('Failed to load staff details:', err);
    }
  };

  const fetchSessions = async () => {
    if (user?.role !== 'Waiter') return;
    setLoadingSessions(true);
    try {
      const res = await adminAPI.getActiveSessions();
      const list = (res.data?.data || res.data || []).filter((s: any) => s.assigned_waiter_id === user.id);
      setActiveSessions(list);

      if (list.length > 0) {
        const sorted = [...list].sort((a: any, b: any) => 
          new Date(b.waiter_assigned_at).getTime() - new Date(a.waiter_assigned_at).getTime()
        );
        const latest = sorted[0];
        if (latest.waiter_assigned_at) {
          const sec = getCooldownSeconds(latest.waiter_assigned_at);
          setCooldownRemaining(sec);
        }
      }
    } catch (err) {
      console.error('Failed to fetch assigned sessions:', err);
    } finally {
      setLoadingSessions(false);
    }
  };

  const fetchDeliveryOrders = async () => {
    if (user?.role !== 'Delivery Person') return;
    setLoadingOrders(true);
    try {
      const res = await adminAPI.getAllOrders();
      const allOrders = res.data?.data || res.data?.rows || [];
      const deliveryOrders = allOrders.filter((o: any) => 
        (o.order_type === 'delivery' || o.channel === 'delivery')
      );
      setOrders(deliveryOrders);
    } catch (err) {
      console.error('Failed to fetch delivery orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  };

  const fetchReceptionData = async () => {
    if (user?.role !== 'Reception') return;
    setLoadingTables(true);
    setLoadingReservations(true);
    try {
      const [tablesRes, sessionsRes, reservationsRes] = await Promise.all([
        adminAPI.getTables(),
        adminAPI.getActiveSessions(),
        adminAPI.getAllReservations({ limit: 100 })
      ]);
      
      const tablesList = tablesRes.data?.data || tablesRes.data || [];
      const sessionsList = sessionsRes.data?.data || sessionsRes.data || [];
      const reservationsList = reservationsRes.data?.data || reservationsRes.data || [];
      
      // Match active sessions to tables
      const enrichedTables = tablesList.map((t: any) => {
        const activeSession = sessionsList.find((s: any) => Number(s.table_number) === Number(t.table_number));
        return {
          ...t,
          activeSession
        };
      });
      
      setReceptionTables(enrichedTables);
      setReceptionReservations(reservationsList);
    } catch (err) {
      console.error('Failed to fetch reception data:', err);
    } finally {
      setLoadingTables(false);
      setLoadingReservations(false);
    }
  };

  const fetchPickupTasks = async () => {
    if (user?.role !== 'Waiter') return;
    setLoadingTasks(true);
    try {
      const res = await adminAPI.getWaiterPickupTasks();
      setPickupTasks(res.data?.data || []);
    } catch (err) {
      console.error('Failed to fetch waiter tasks:', err);
    } finally {
      setLoadingTasks(false);
    }
  };

  const handleToggleTask = async (taskId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'pending' ? 'completed' : 'pending';
    try {
      await adminAPI.updateWaiterPickupTask(taskId, { status: nextStatus });
      fetchPickupTasks();
      fetchSessions();
    } catch (err) {
      console.error('Failed to toggle task status:', err);
      alert('Failed to update task status');
    }
  };

  useEffect(() => {
    fetchProfile();
    if (user?.role === 'Waiter') {
      fetchSessions();
      fetchPickupTasks();
    } else if (user?.role === 'Delivery Person') {
      fetchDeliveryOrders();
    } else if (user?.role === 'Reception') {
      fetchReceptionData();
    }
  }, [user]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (cooldownRemaining > 0) {
        setCooldownRemaining(prev => prev - 1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownRemaining]);

  useEffect(() => {
    const poll = setInterval(() => {
      if (user?.role === 'Waiter') {
        fetchSessions();
        fetchPickupTasks();
      } else if (user?.role === 'Delivery Person') {
        fetchDeliveryOrders();
      } else if (user?.role === 'Reception') {
        fetchReceptionData();
      }
    }, 15000);
    return () => clearInterval(poll);
  }, [user]);

  const getCooldownSeconds = (assignedAtStr: string) => {
    if (!assignedAtStr) return 0;
    const assignedAt = new Date(assignedAtStr).getTime();
    const now = new Date().getTime();
    const diffMs = now - assignedAt;
    const cooldownMs = 5 * 60 * 1000;
    if (diffMs < cooldownMs) {
      return Math.ceil((cooldownMs - diffMs) / 1000);
    }
    return 0;
  };

  const formatCooldown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  };



  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    try {
      await adminAPI.updateOrderStatus(orderId, { status });
      alert(`Order status updated to: ${status}`);
      fetchDeliveryOrders();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Failed to update order status.');
    }
  };

  const getCardGradient = () => {
    switch (user?.role) {
      case 'Waiter': return 'from-indigo-600 via-purple-600 to-pink-500';
      case 'Delivery Person': return 'from-orange-500 via-red-500 to-amber-500';
      case 'Reception': return 'from-teal-500 via-emerald-600 to-cyan-500';
      case 'Chef': return 'from-violet-600 via-indigo-700 to-purple-800';
      default: return 'from-blue-600 to-indigo-700';
    }
  };


  const availableDeliveries = orders.filter(o => o.status === 'ready');
  const activeDeliveries = orders.filter(o => o.status === 'out_for_delivery');

  return (
    <div className="space-y-8">
      {/* Upper Grid - ID Card and Clock In */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* === DIGITAL ID CARD === */}
        <div className="flex flex-col items-center justify-center">
          <div className={`w-full max-w-sm bg-gradient-to-br ${getCardGradient()} text-white rounded-2xl shadow-2xl overflow-hidden relative border border-white/20 p-6 flex flex-col justify-between h-96`}>
            
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -mr-10 -mt-10" />
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-black/10 rounded-full blur-2xl -ml-10 -mb-10" />
            
            <div className="flex justify-between items-start z-10">
              <div>
                <span className="text-xs uppercase tracking-widest font-semibold opacity-70">BiteBuddy Staff</span>
                <h3 className="text-xl font-black tracking-tight mt-0.5">DIGITAL ID CARD</h3>
              </div>
              <div className="bg-white/20 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20">
                <span className="text-xs font-bold uppercase tracking-wider">{user?.role}</span>
              </div>
            </div>

            <div className="flex items-center gap-5 my-auto z-10">
              <div className="w-20 h-20 bg-white/25 backdrop-blur-md rounded-2xl flex items-center justify-center text-3xl font-bold border border-white/30 shadow-inner">
                {user?.full_name?.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight leading-tight">{profile?.full_name || user?.full_name}</p>
                <p className="text-xs font-mono opacity-80 mt-1">{profile?.email || user?.email}</p>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[10px] uppercase font-bold opacity-60">ID:</span>
                  <span className="text-sm font-mono font-bold tracking-wider">{profile?.employee_id || 'EMP-LOADING'}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-between items-end border-t border-white/20 pt-4 z-10">
              <div className="text-left">
                <p className="text-[9px] uppercase tracking-wider font-semibold opacity-60">Security Chip</p>
                <div className="w-8 h-6 bg-yellow-400/80 rounded-md border border-white/20 shadow-inner mt-1 relative overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-pulse" />
                </div>
              </div>
              
              <div className="bg-white p-1 rounded-lg shadow-md">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BiteBuddyStaff-${profile?.employee_id || user?.id}`}
                  alt="Staff ID QR"
                  className="w-16 h-16"
                />
              </div>
            </div>
          </div>
        </div>

        {/* === ATTENDANCE TRACKER === */}
        <AttendanceDeskPanel />

      </div>

      {/* Waiter specific active table sessions list */}
      {user?.role === 'Waiter' && (
        <>
          <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6 mb-8">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-800">My Assigned Tables</h3>
                  <p className="text-xs text-gray-400">Active dining tables currently under your service</p>
                </div>
              </div>
              
              <div className={`px-4 py-2 rounded-xl flex items-center gap-2 border text-sm font-semibold transition-all ${
                cooldownRemaining > 0 
                  ? 'bg-orange-50 border-orange-200 text-orange-700' 
                  : 'bg-green-50 border-green-200 text-green-700'
              }`}>
                <Timer className="w-4 h-4" />
                <span>
                  {cooldownRemaining > 0 
                    ? `Cooldown Active: ${formatCooldown(cooldownRemaining)}` 
                    : 'Ready for new assignments'}
                </span>
              </div>
            </div>

            {loadingSessions ? (
              <div className="flex justify-center items-center py-12">
                <div className="animate-spin w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full" />
              </div>
            ) : activeSessions.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {activeSessions.map((session) => (
                  <div key={session.id} className="border border-gray-100 bg-gradient-to-br from-white to-gray-50 rounded-xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex justify-between items-start">
                        <div className="bg-indigo-600 text-white font-black text-lg px-3 py-1.5 rounded-lg">
                          Table {session.table_number || 'N/A'}
                        </div>
                        <span className="px-2 py-1 bg-green-50 border border-green-200 text-green-700 rounded-full text-xs font-bold uppercase tracking-wider">
                          Active Session
                        </span>
                      </div>

                      <div>
                        <h4 className="font-bold text-gray-800 text-md truncate">{session.guest_name || 'Guest Host'}</h4>
                        <p className="text-xs text-gray-400 mt-0.5">Code: <strong className="font-mono text-gray-600">{session.session_code}</strong></p>
                      </div>

                      <div className="grid grid-cols-2 gap-4 border-t border-gray-100 pt-3">
                        <div>
                          <p className="text-[10px] text-gray-400 uppercase font-semibold">Guests</p>
                          <p className="text-sm font-bold text-gray-700 mt-0.5">{session.party_size || session.capacity || 2} People</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-gray-400 uppercase font-semibold">Bill Amount</p>
                          <p className="text-sm font-bold text-gray-700 mt-0.5">₹{parseFloat(session.total_amount).toFixed(2)}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 pt-3 border-t border-gray-100">
                      <a
                        href={`http://localhost:5173/session/${session.session_code}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold transition flex items-center justify-center gap-2"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Assist Guests (PWA Mode)
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-gray-100 rounded-2xl bg-gray-50/50">
                <p className="text-sm text-gray-500 font-semibold">No tables currently assigned to you.</p>
                <p className="text-xs text-gray-400 mt-1">Once a new table session is created, you will be auto-allocated here.</p>
              </div>
            )}
          </div>

          {/* Kitchen Pickup Tasks Queue */}
          <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center text-orange-600">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-800">Kitchen Pickup Tasks Queue</h3>
                  <p className="text-xs text-gray-400">Collect prepared orders from the kitchen counter and serve them to tables</p>
                </div>
              </div>
              <button 
                onClick={fetchPickupTasks}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-lg text-xs font-bold transition"
              >
                <RefreshCcw className="w-3.5 h-3.5" />
                Refresh Tasks
              </button>
            </div>

            {loadingTasks ? (
              <div className="flex justify-center items-center py-12">
                <div className="animate-spin w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full" />
              </div>
            ) : pickupTasks.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {pickupTasks.map((task) => (
                  <div 
                    key={task.id} 
                    className={`border rounded-xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${
                      task.status === 'completed' 
                        ? 'border-green-150 bg-green-50/5 border-l-4 border-l-green-500' 
                        : 'border-yellow-150 bg-yellow-50/5 border-l-4 border-l-yellow-500'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex justify-between items-start">
                        <div className={`font-black text-md px-3 py-1.5 rounded-lg ${
                          task.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          Table {task.table_number || 'N/A'}
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          task.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {task.status === 'completed' ? '✓ Served' : '🔔 Prepared'}
                        </span>
                      </div>

                      <div>
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-gray-400 font-mono">{task.order_number}</span>
                          <span className="text-xs text-gray-500 font-semibold">{task.guest_name || 'Guest'}</span>
                        </div>
                      </div>

                      <div className="border-t border-gray-100 pt-3">
                        <p className="text-[10px] text-gray-400 uppercase font-semibold mb-1.5">Prepared Items</p>
                        <div className="space-y-1">
                          {(task.items || []).map((item: any, i: number) => (
                            <div key={i} className="flex justify-between text-xs text-gray-700">
                              <span className="font-medium">{item.item_name}</span>
                              <span className="font-bold text-gray-500">x{item.quantity}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 pt-3 border-t border-gray-100">
                      <button
                        onClick={() => handleToggleTask(task.id, task.status)}
                        className={`w-full py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                          task.status === 'completed'
                            ? 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                            : 'bg-orange-600 hover:bg-orange-700 text-white shadow-md shadow-orange-100'
                        }`}
                      >
                        {task.status === 'completed' ? 'Mark as Pending Pickup' : 'Mark as Delivered / Served'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-gray-100 rounded-2xl bg-gray-50/50">
                <p className="text-sm text-gray-500 font-semibold">No prepared orders to pick up right now.</p>
                <p className="text-xs text-gray-400 mt-1">Once the kitchen marks an order as ready for your assigned tables, a pickup task will appear here.</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Delivery person specific delivery list */}
      {user?.role === 'Delivery Person' && (
        <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6 pb-4 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center text-orange-600">
                <Navigation className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-800">Delivery Dashboard</h3>
                <p className="text-xs text-gray-400">Accept and fulfill local delivery orders</p>
              </div>
            </div>

            <div className="flex bg-gray-100 p-1.5 rounded-xl border border-gray-100/50">
              <button
                onClick={() => setDeliveryTab('available')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                  deliveryTab === 'available' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Available ({availableDeliveries.length})
              </button>
              <button
                onClick={() => setDeliveryTab('active')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                  deliveryTab === 'active' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                On-Going ({activeDeliveries.length})
              </button>
            </div>
          </div>

          {loadingOrders ? (
            <div className="flex justify-center items-center py-12">
              <div className="animate-spin w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full" />
            </div>
          ) : deliveryTab === 'available' ? (
            availableDeliveries.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {availableDeliveries.map((order) => (
                  <div key={order.id} className="border border-gray-100 rounded-xl p-5 bg-white shadow-sm flex flex-col justify-between border-l-4 border-l-yellow-500">
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-bold text-gray-800">{order.order_number}</span>
                        <span className="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded-lg uppercase">
                          Ready for Pickup
                        </span>
                      </div>
                      
                      <div className="space-y-1.5 text-xs text-gray-600">
                        <p><strong>Customer:</strong> {order.customer_name || 'Guest'}</p>
                        <p className="flex items-center gap-1.5"><strong>Phone:</strong> <Phone className="w-3 h-3 text-gray-400" /> {order.customer_mobile || 'N/A'}</p>
                        <p className="flex items-start gap-1.5"><strong>Address:</strong> <MapPin className="w-3 h-3 text-gray-400 mt-0.5" /> {order.delivery_address || 'Address N/A'}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => handleUpdateOrderStatus(order.id, 'out_for_delivery')}
                      className="mt-5 w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-2"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Accept & Start Delivery
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-gray-100 rounded-2xl bg-gray-50/50">
                <p className="text-sm text-gray-500 font-semibold">No available delivery orders ready for pickup.</p>
                <p className="text-xs text-gray-400 mt-1">Once the kitchen completes preparation of a delivery order, it will show up here.</p>
              </div>
            )
          ) : (
            activeDeliveries.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {activeDeliveries.map((order) => (
                  <div key={order.id} className="border border-orange-200 border-2 rounded-xl p-5 bg-gradient-to-br from-white to-orange-50/30 shadow-sm flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-bold text-gray-800">{order.order_number}</span>
                        <span className="px-2.5 py-1 bg-orange-100 text-orange-800 text-xs font-bold rounded-lg uppercase tracking-wide">
                          Out for Delivery
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-gray-600">
                        <p><strong>Customer:</strong> {order.customer_name || 'Guest'}</p>
                        <p className="flex items-center gap-1.5"><strong>Phone:</strong> <Phone className="w-3 h-3 text-orange-400" /> {order.customer_mobile || 'N/A'}</p>
                        <p className="flex items-start gap-1.5"><strong>Address:</strong> <MapPin className="w-3 h-3 text-orange-400 mt-0.5" /> {order.delivery_address || 'Address N/A'}</p>
                        {order.chef_note && <p className="bg-yellow-50 border border-yellow-100 p-2 rounded text-yellow-800 text-[11px] mt-2"><strong>Notes:</strong> {order.chef_note}</p>}
                      </div>
                    </div>

                    <button
                      onClick={() => handleUpdateOrderStatus(order.id, 'delivered')}
                      className="mt-5 w-full py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-2 shadow-md shadow-green-100"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Mark as Delivered & Complete
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 border-2 border-dashed border-gray-100 rounded-2xl bg-gray-50/50">
                <p className="text-sm text-gray-500 font-semibold">You have no active on-going deliveries.</p>
                <p className="text-xs text-gray-400 mt-1">Navigate to "Available" tab to accept a delivery assignment.</p>
              </div>
            )
          )}
        </div>
      )}

      {/* Chef specific KDS Quick Link */}
      {user?.role === 'Chef' && (
        <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-8 flex flex-col items-center text-center">
          <div className="w-16 h-16 rounded-full bg-violet-100 flex items-center justify-center text-violet-600 mb-4 animate-pulse">
            <Utensils className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-gray-800">Kitchen Display System (KDS)</h3>
          <p className="text-sm text-gray-500 mt-2 max-w-md">
            As a Chef, you can manage active kitchen tickets, track order preparations, and notify staff when orders are ready.
          </p>
          <a
            href="http://localhost:5174/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 px-8 py-3.5 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-lg shadow-violet-200 transition flex items-center gap-2 transform hover:-translate-y-0.5"
          >
            <ExternalLink className="w-5 h-5" />
            Launch KDS & Start Work
          </a>
        </div>
      )}

      {/* Reception specific Receptionist Desk */}
      {user?.role === 'Reception' && (
        <ReceptionDashboard 
          tables={receptionTables} 
          loadingTables={loadingTables}
          reservations={receptionReservations}
          loadingReservations={loadingReservations}
          onRefresh={fetchReceptionData}
        />
      )}
    </div>
  );
}

interface ReceptionDashboardProps {
  tables: any[];
  loadingTables: boolean;
  reservations: any[];
  loadingReservations: boolean;
  onRefresh: () => void;
}

function SessionTimeTracker({ createdAt, expiresAt }: { createdAt: string; expiresAt: string }) {
  const [elapsed, setElapsed] = useState('');
  const [remaining, setRemaining] = useState('');

  useEffect(() => {
    const updateTimes = () => {
      if (!createdAt) return;
      const now = new Date();
      
      // Elapsed
      const elapsedMs = now.getTime() - new Date(createdAt).getTime();
      const elapsedMins = Math.max(0, Math.floor(elapsedMs / 60000));
      const elapsedHrs = Math.floor(elapsedMins / 60);
      const elapsedMinsRemain = elapsedMins % 60;
      setElapsed(elapsedHrs > 0 ? `${elapsedHrs}h ${elapsedMinsRemain}m` : `${elapsedMinsRemain}m`);

      // Remaining
      if (expiresAt) {
        const remainMs = new Date(expiresAt).getTime() - now.getTime();
        const remainMins = Math.floor(remainMs / 60000);
        if (remainMins <= 0) {
          setRemaining('Expired');
        } else {
          const remainHrs = Math.floor(remainMins / 60);
          const remainMinsRemain = remainMins % 60;
          setRemaining(remainHrs > 0 ? `${remainHrs}h ${remainMinsRemain}m` : `${remainMins}m`);
        }
      }
    };

    updateTimes();
    const interval = setInterval(updateTimes, 30000); // update every 30s
    return () => clearInterval(interval);
  }, [createdAt, expiresAt]);

  return (
    <div className="grid grid-cols-2 gap-2 text-xs border-t border-gray-100 pt-2.5 mt-2.5">
      <div>
        <p className="text-[10px] text-gray-400 uppercase font-semibold">Time Seated</p>
        <p className="font-bold text-gray-700">{elapsed} ago</p>
      </div>
      <div>
        <p className="text-[10px] text-gray-400 uppercase font-semibold">Remaining</p>
        <p className={`font-bold ${remaining === 'Expired' ? 'text-red-500' : 'text-gray-700'}`}>{remaining}</p>
      </div>
    </div>
  );
}

function ReceptionDashboard({ 
  tables, 
  loadingTables, 
  reservations, 
  loadingReservations, 
  onRefresh 
}: ReceptionDashboardProps) {
  const [resTab, setResTab] = useState<'standard' | 'banquet'>('standard');

  const standardRes = reservations.filter(r => r.booking_type !== 'banquet');
  const banquetRes = reservations.filter(r => r.booking_type === 'banquet');

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed': return 'bg-green-100 text-green-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'seated': return 'bg-blue-100 text-blue-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getTableStatusStyle = (status: string, isBanquet: boolean) => {
    if (isBanquet) {
      if (status === 'in_use') return 'border-l-8 border-l-purple-600 bg-purple-50/20 border-purple-200';
      if (status === 'reserved') return 'border-l-8 border-purple-400 bg-purple-50/10 border-purple-100';
      return 'border-l-8 border-l-green-500 bg-green-50/20 border-green-200';
    }
    if (status === 'in_use') return 'border-l-4 border-l-red-500 border-red-100 bg-red-50/5';
    if (status === 'reserved') return 'border-l-4 border-l-yellow-500 border-yellow-100 bg-yellow-50/5';
    return 'border-l-4 border-l-green-500 border-green-100 bg-green-50/5';
  };

  return (
    <div className="space-y-8">
      {/* 1. Floor & Table Status tracker */}
      <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6">
        <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-150">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center text-teal-600">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-800">Reception Table Tracker</h3>
              <p className="text-xs text-gray-400">Live seating arrangement and active dining sessions</p>
            </div>
          </div>
          <button 
            onClick={onRefresh}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-lg text-xs font-bold transition"
          >
            <RefreshCcw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {loadingTables ? (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full" />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {tables.map((t: any) => {
              const isBanquet = Number(t.table_number) === 99;
              const hasSession = !!t.activeSession;
              const statusLabel = hasSession ? 'in_use' : (t.status || 'available');
              
              return (
                <div 
                  key={t.id} 
                  className={`border rounded-xl p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between ${getTableStatusStyle(statusLabel, isBanquet)}`}
                >
                  <div className="space-y-3">
                    <div className="flex justify-between items-start">
                      <div className={`font-black text-md px-3 py-1 rounded-lg ${
                        isBanquet 
                          ? 'bg-purple-600 text-white shadow shadow-purple-200' 
                          : 'bg-gray-100 text-gray-800'
                      }`}>
                        {isBanquet ? '👑 Banquet Hall' : `Table ${t.table_number}`}
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        statusLabel === 'in_use' ? 'bg-red-100 text-red-800' :
                        statusLabel === 'reserved' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-green-100 text-green-800'
                      }`}>
                        {statusLabel === 'in_use' ? '🔴 In Use' :
                         statusLabel === 'reserved' ? '🟡 Reserved' :
                         '🟢 Free'}
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <span>Capacity: <strong>{t.capacity} Guests</strong></span>
                        {t.location && <span>• {t.location}</span>}
                      </div>
                    </div>

                    {hasSession ? (
                      <div className="space-y-2 pt-2 border-t border-gray-100 mt-2">
                        <div className="text-xs">
                          <p className="text-gray-400 font-semibold uppercase text-[9px]">Guest Host</p>
                          <p className="font-bold text-gray-700 truncate">{t.activeSession.guest_name || 'Walk-In Guest'}</p>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <p className="text-gray-400 font-semibold uppercase text-[9px]">Party Size</p>
                            <p className="font-bold text-gray-700">{t.activeSession.party_size} Seated</p>
                          </div>
                          <div>
                            <p className="text-gray-400 font-semibold uppercase text-[9px]">Total Spend</p>
                            <p className="font-bold text-teal-600">₹{parseFloat(t.activeSession.total_amount || 0).toFixed(2)}</p>
                          </div>
                        </div>

                        {t.activeSession.assigned_waiter_name && (
                          <div className="text-xs pt-1">
                            <p className="text-gray-400 font-semibold uppercase text-[9px]">Assigned Waiter</p>
                            <p className="font-bold text-gray-700">{t.activeSession.assigned_waiter_name}</p>
                          </div>
                        )}

                        <SessionTimeTracker 
                          createdAt={t.activeSession.created_at} 
                          expiresAt={t.activeSession.expires_at} 
                        />
                      </div>
                    ) : (
                      <div className="pt-8 text-center text-xs text-gray-400 font-medium">
                        {statusLabel === 'reserved' ? 'Booked for upcoming reservation' : 'Available for walk-in seating'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Reservations Ledger */}
      <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-6 pb-4 border-b border-gray-150">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-600">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-800">Reservations Ledger</h3>
              <p className="text-xs text-gray-400">View and track customer table & banquet hall bookings</p>
            </div>
          </div>

          <div className="flex bg-gray-100 p-1.5 rounded-xl border border-gray-150/40">
            <button
              onClick={() => setResTab('standard')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                resTab === 'standard' ? 'bg-white text-teal-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Standard Tables ({standardRes.length})
            </button>
            <button
              onClick={() => setResTab('banquet')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                resTab === 'banquet' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Banquet Hall ({banquetRes.length})
            </button>
          </div>
        </div>

        {loadingReservations ? (
          <div className="flex justify-center items-center py-12">
            <div className="animate-spin w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full" />
          </div>
        ) : resTab === 'standard' ? (
          standardRes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {standardRes.map((res: any) => (
                <div key={res.id} className="border border-gray-100 rounded-xl p-5 bg-white shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-gray-400 font-mono">{res.reservation_number}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${getStatusColor(res.status)}`}>
                        {res.status}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-bold text-gray-800 text-sm">{res.guest_name}</h4>
                      <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-gray-400" /> {res.guest_phone || 'N/A'}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs pt-3 border-t border-gray-50">
                      <div>
                        <p className="text-gray-400 font-semibold uppercase text-[9px]">Date</p>
                        <p className="font-bold text-gray-700 mt-0.5">
                          {new Date(res.booked_for).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 font-semibold uppercase text-[9px]">Time</p>
                        <p className="font-bold text-gray-700 mt-0.5">
                          {new Date(res.booked_for).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      <div>
                        <p className="text-gray-400 font-semibold uppercase text-[9px]">Party</p>
                        <p className="font-bold text-gray-700 mt-0.5">{res.party_size} Guests</p>
                      </div>
                    </div>

                    {res.table_number && (
                      <div className="bg-teal-50/50 border border-teal-100 p-2.5 rounded-lg text-xs text-teal-800 font-semibold flex justify-between items-center mt-2">
                        <span>Assigned Table:</span>
                        <span className="text-sm font-bold bg-teal-100 px-2 py-0.5 rounded text-teal-900">T-{res.table_number}</span>
                      </div>
                    )}

                    {res.special_requests && (
                      <div className="bg-yellow-50 border border-yellow-100 p-2.5 rounded-lg text-[11px] text-yellow-800">
                        <strong>Requests:</strong> "{res.special_requests}"
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 border-2 border-dashed border-gray-100 rounded-2xl bg-gray-50/50">
              <p className="text-sm text-gray-500 font-semibold">No standard table reservations booked yet.</p>
              <p className="text-xs text-gray-400 mt-1">Bookings requested from the online portal or created in-person will appear here.</p>
            </div>
          )
        ) : (
          banquetRes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {banquetRes.map((res: any) => {
                const onlinePrefs = typeof res.online_preferences === 'string' ? JSON.parse(res.online_preferences) : (res.online_preferences || {});
                const estimatedCost = onlinePrefs.estimated_banquet_cost || (res.party_size * 500); // fallback calculation
                
                return (
                  <div key={res.id} className="border-2 border-purple-100 rounded-xl p-5 bg-gradient-to-br from-white to-purple-50/10 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-bold text-purple-600 font-mono tracking-wider">{res.reservation_number}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${getStatusColor(res.status)}`}>
                          {res.status}
                        </span>
                      </div>

                      <div>
                        <h4 className="font-extrabold text-gray-800 text-sm flex items-center gap-1.5">
                          <span>🏢</span> {res.guest_name}
                        </h4>
                        <p className="text-xs text-gray-500 mt-1 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-purple-400" /> {res.guest_phone || 'N/A'}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs pt-3 border-t border-purple-50">
                        <div>
                          <p className="text-purple-400 font-semibold uppercase text-[9px]">Date</p>
                          <p className="font-bold text-gray-700 mt-0.5">
                            {new Date(res.booked_for).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                          </p>
                        </div>
                        <div>
                          <p className="text-purple-400 font-semibold uppercase text-[9px]">Slot</p>
                          <p className="font-bold text-gray-700 mt-0.5">
                            {new Date(res.booked_for).getHours() < 15 ? '☀️ Lunch (11:30)' : '🌙 Dinner (18:30)'}
                          </p>
                        </div>
                        <div>
                          <p className="text-purple-400 font-semibold uppercase text-[9px]">Gathering</p>
                          <p className="font-bold text-gray-700 mt-0.5">{res.party_size} Diners</p>
                        </div>
                      </div>

                      <div className="bg-purple-50 border border-purple-100 p-2.5 rounded-lg text-xs text-purple-800 font-semibold flex justify-between items-center mt-2">
                        <span>Est. Banquet Cost:</span>
                        <span className="text-sm font-extrabold text-purple-900">₹{parseFloat(estimatedCost).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                      </div>

                      {res.special_requests && (
                        <div className="bg-yellow-50 border border-yellow-100 p-2.5 rounded-lg text-[11px] text-yellow-800">
                          <strong>Catering Details:</strong> "{res.special_requests}"
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 border-2 border-dashed border-purple-100 rounded-2xl bg-purple-50/10">
              <p className="text-sm text-purple-600 font-semibold">No Banquet Hall events scheduled yet.</p>
              <p className="text-xs text-gray-400 mt-1">Rent requests for the Banquet Hall section will display here.</p>
            </div>
          )
        )}
      </div>
    </div>
  );
}

 
