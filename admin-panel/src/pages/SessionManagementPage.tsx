import { useState, useEffect } from 'react';
import { adminAPI } from '../lib/api';
import { Users, Clock, DollarSign, ShoppingBag, AlertCircle, XCircle, Trash2 } from 'lucide-react';

interface SessionMember {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_mobile: string;
  joined_at: string;
}

interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

interface Order {
  id: string;
  customer_id: string;
  order_number: string;
  total_amount: number;
  payment_status: string;
  status: string;
  created_at: string;
  items: OrderItem[];
}

interface SessionDetails {
  id: string;
  session_code: string;
  table_number: string;
  host_name: string;
  host_mobile: string;
  party_size: number;
  status: string;
  created_at: string;
  members: SessionMember[];
  orders: Order[];
}

interface ActiveSession {
  id: string;
  session_code: string;
  table_number: string;
  host_name: string;
  host_mobile: string;
  party_size: number;
  status: string;
  created_at: string;
  capacity: number;
  member_count: number;
  order_count: number;
  total_amount: number;
  pending_payment: number;
}

export default function SessionManagementPage() {
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<SessionDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSessions = async () => {
    try {
      const response = await adminAPI.getActiveSessions();
      setSessions(response.data.data || []);
      setError(null);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to fetch sessions');
    } finally {
      setLoading(false);
    }
  };

  const fetchSessionDetails = async (sessionCode: string) => {
    setDetailsLoading(true);
    try {
      const response = await adminAPI.getSessionDetails(sessionCode);
      setSelectedSession(response.data.data);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Failed to fetch session details');
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleEndSession = async (sessionCode: string) => {
    if (!confirm(`Are you sure you want to end session ${sessionCode}?`)) return;

    try {
      await adminAPI.endSession(sessionCode);
      alert('Session ended successfully');
      setSelectedSession(null);
      fetchSessions();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Failed to end session');
    }
  };

  const handleEndAllSessions = async () => {
    if (!confirm('Are you sure you want to end ALL active sessions? This action cannot be undone.')) return;

    try {
      const response = await adminAPI.endAllSessions();
      alert(response.data.message || 'All sessions ended successfully');
      setSelectedSession(null);
      fetchSessions();
    } catch (err: any) {
      alert(err.response?.data?.error?.message || 'Failed to end all sessions');
    }
  };

  useEffect(() => {
    fetchSessions();
    const interval = setInterval(fetchSessions, 10000); // Refresh every 10 seconds
    return () => clearInterval(interval);
  }, []);

  const formatCurrency = (amount: number | string | null | undefined) => {
    const val = typeof amount === 'string' ? parseFloat(amount) : amount;
    return `₹${(val || 0).toFixed(2)}`;
  };
  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Loading sessions...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Session Management</h1>
          <p className="text-gray-600 mt-1">Monitor and control all active dining sessions</p>
        </div>
        {sessions.length > 0 && (
          <button
            onClick={handleEndAllSessions}
            className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            End All Sessions
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="text-red-800">{error}</div>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">No Active Sessions</h3>
          <p className="text-gray-600">There are currently no active dining sessions.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Sessions List */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Active Sessions ({sessions.length})
            </h2>
            {sessions.map((session) => (
              <div
                key={session.id}
                className={`bg-white rounded-lg shadow p-4 cursor-pointer transition-all ${
                  selectedSession?.session_code === session.session_code
                    ? 'ring-2 ring-blue-500'
                    : 'hover:shadow-md'
                }`}
                onClick={() => fetchSessionDetails(session.session_code)}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold text-gray-900">
                        {parseInt(session.table_number, 10) === 0 ? 'Takeaway' : `Table ${session.table_number}`}
                      </h3>
                      <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded">
                        {session.session_code}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">
                      Host: {session.host_name} • {session.host_mobile}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEndSession(session.session_code);
                    }}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="End Session"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Users className="w-4 h-4" />
                    <span>
                      {session.member_count}/{session.party_size} guests
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <ShoppingBag className="w-4 h-4" />
                    <span>{session.order_count} orders</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <DollarSign className="w-4 h-4" />
                    <span>{formatCurrency(Number(session.total_amount))}</span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-600">
                    <Clock className="w-4 h-4" />
                    <span>{formatDateTime(session.created_at)}</span>
                  </div>
                </div>

                {Number(session.pending_payment) > 0 && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <div className="flex items-center gap-2 text-orange-600 text-sm font-medium">
                      <AlertCircle className="w-4 h-4" />
                      Pending Payment: {formatCurrency(Number(session.pending_payment))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Session Details */}
          <div className="lg:sticky lg:top-6 lg:self-start">
            {!selectedSession ? (
              <div className="bg-white rounded-lg shadow p-12 text-center">
                <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  Select a Session
                </h3>
                <p className="text-gray-600">
                  Click on a session to view detailed information
                </p>
              </div>
            ) : detailsLoading ? (
              <div className="bg-white rounded-lg shadow p-12 text-center">
                <div className="text-gray-500">Loading details...</div>
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow overflow-hidden">
                {/* Header */}
                <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 text-white">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="text-2xl font-bold">{parseInt(selectedSession.table_number, 10) === 0 ? 'Takeaway' : `Table ${selectedSession.table_number}`}</h2>
                      <p className="text-blue-100 mt-1">Session: {selectedSession.session_code}</p>
                    </div>
                    <button
                      onClick={() => handleEndSession(selectedSession.session_code)}
                      className="px-4 py-2 bg-white text-red-600 rounded-lg hover:bg-red-50 transition-colors font-medium"
                    >
                      End Session
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Host Information */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Host Information</h3>
                    <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Name:</span>
                        <span className="font-medium">{selectedSession.host_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Mobile:</span>
                        <span className="font-medium">{selectedSession.host_mobile}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Party Size:</span>
                        <span className="font-medium">{selectedSession.party_size} guests</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Started:</span>
                        <span className="font-medium">{formatDateTime(selectedSession.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Members */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">
                      Session Members ({selectedSession.members.length})
                    </h3>
                    <div className="space-y-2">
                      {selectedSession.members.map((member) => (
                        <div key={member.id} className="bg-gray-50 rounded-lg p-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-medium text-gray-900">{member.customer_name}</p>
                              <p className="text-sm text-gray-600">{member.customer_mobile}</p>
                            </div>
                            <span className="text-xs text-gray-500">
                              {formatDateTime(member.joined_at)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Orders */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">
                      Orders ({selectedSession.orders.length})
                    </h3>
                    <div className="space-y-3">
                      {selectedSession.orders.map((order) => (
                        <div key={order.id} className="border border-gray-200 rounded-lg p-4">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <p className="font-medium text-gray-900">#{order.order_number}</p>
                              <p className="text-sm text-gray-600">{formatDateTime(order.created_at)}</p>
                            </div>
                            <div className="text-right">
                              <span
                                className={`px-2 py-1 text-xs font-medium rounded ${
                                  order.payment_status === 'paid'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-orange-100 text-orange-800'
                                }`}
                              >
                                {order.payment_status}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-2">
                            {order.items.map((item) => (
                              <div key={item.id} className="flex justify-between text-sm">
                                <span className="text-gray-600">
                                  {item.quantity}x {item.item_name}
                                </span>
                                <span className="font-medium">{formatCurrency(item.line_total)}</span>
                              </div>
                            ))}
                          </div>

                          <div className="mt-3 pt-3 border-t border-gray-200 flex justify-between font-semibold">
                            <span>Total</span>
                            <span>{formatCurrency(order.total_amount)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Summary */}
                  <div className="bg-blue-50 rounded-lg p-4">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-gray-700 font-medium">Total Orders:</span>
                      <span className="text-lg font-bold text-gray-900">
                        {selectedSession.orders.length}
                      </span>
                    </div>
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-gray-700 font-medium">Total Amount:</span>
                      <span className="text-lg font-bold text-gray-900">
                        {formatCurrency(
                          selectedSession.orders.reduce((sum, order) => sum + order.total_amount, 0)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-gray-700 font-medium">Pending Payment:</span>
                      <span className="text-lg font-bold text-orange-600">
                        {formatCurrency(
                          selectedSession.orders
                            .filter((order) => order.payment_status === 'pending')
                            .reduce((sum, order) => sum + order.total_amount, 0)
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

 