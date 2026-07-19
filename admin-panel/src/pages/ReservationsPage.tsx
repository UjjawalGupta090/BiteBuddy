import { useState, useEffect } from 'react';
import { adminAPI } from '../lib/api';
import { Users, Clock, Calendar, Phone, User, MapPin, CheckCircle, XCircle, AlertCircle } from 'lucide-react';

interface Reservation {
  id: string;
  customer_id: string | null;
  customer_name: string | null;
  customer_mobile: string | null;
  customer_email: string | null;
  guest_name: string;
  guest_phone: string | null;
  party_size: number;
  booked_for: string;
  status: string;
  special_requests: string | null;
  created_at: string;
  booking_type: string;
  mode: string;
  table_number?: string | number | null;
}

interface WaitlistEntry {
  id: string;
  customer_name: string;
  customer_mobile: string;
  party_size: number;
  status: string;
  created_at: string;
  estimated_wait_time: number;
  position: number;
}

export default function ReservationsPage() {
  const [activeTab, setActiveTab] = useState<'reservations' | 'waitlist'>('reservations');
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [selectedItem, setSelectedItem] = useState<Reservation | WaitlistEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const fetchReservations = async () => {
    setLoading(true);
    try {
      const response = await adminAPI.getAllReservations({
        status: statusFilter || undefined,
        date: dateFilter || undefined,
        page: 1,
        limit: 50,
      });
      setReservations(response.data.data || []);
    } catch (error) {
      console.error('Error fetching reservations:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchWaitlist = async () => {
    setLoading(true);
    try {
      const response = await adminAPI.getWaitlist();
      setWaitlist(response.data.data || []);
    } catch (error) {
      console.error('Error fetching waitlist:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'reservations') {
      fetchReservations();
    } else {
      fetchWaitlist();
    }
  }, [activeTab, statusFilter, dateFilter]);

  const formatDate = (dateString: string) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return 'N/A';
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatTime = (timeString: string) => {
    if (!timeString) return 'N/A';
    if (timeString.includes('T') || !isNaN(Date.parse(timeString))) {
      const date = new Date(timeString);
      if (isNaN(date.getTime())) return 'N/A';
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return timeString.slice(0, 5);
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed':
      case 'seated':
        return 'bg-green-100 text-green-800';
      case 'pending':
      case 'waiting':
        return 'bg-yellow-100 text-yellow-800';
      case 'cancelled':
      case 'no-show':
        return 'bg-red-100 text-red-800';
      case 'completed':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const isReservation = (item: any): item is Reservation => {
    return item && 'booked_for' in item;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Reservations & Waitlist</h1>
        <p className="text-gray-600 mt-1">Manage table reservations and walk-in waitlist</p>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg shadow">
        <div className="border-b border-gray-200">
          <nav className="flex -mb-px">
            <button
              onClick={() => setActiveTab('reservations')}
              className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'reservations'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                <span>Reservations</span>
              </div>
            </button>
            <button
              onClick={() => setActiveTab('waitlist')}
              className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'waitlist'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                <span>Waitlist ({waitlist.filter(w => w.status === 'waiting').length})</span>
              </div>
            </button>
          </nav>
        </div>

        {/* Filters */}
        {activeTab === 'reservations' && (
          <div className="p-4 border-b border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="seated">Seated</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="no-show">No Show</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-gray-500">Loading...</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* List */}
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">
              {activeTab === 'reservations' ? `Reservations (${reservations.length})` : `Waitlist (${waitlist.length})`}
            </h2>

            <div className="space-y-3 max-h-[700px] overflow-y-auto">
              {activeTab === 'reservations' ? (
                reservations.map((reservation) => (
                  <div
                    key={reservation.id}
                    onClick={() => setSelectedItem(reservation)}
                    className={`bg-white rounded-lg shadow p-4 cursor-pointer transition-all ${
                      selectedItem?.id === reservation.id ? 'ring-2 ring-blue-500' : 'hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <h3 className="font-semibold text-gray-900">{reservation.customer_name || reservation.guest_name}</h3>
                        <p className="text-sm text-gray-600 mt-1">{reservation.customer_mobile || reservation.guest_phone || 'N/A'}</p>
                        {reservation.customer_email && (
                          <p className="text-xs text-gray-500">{reservation.customer_email}</p>
                        )}
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(reservation.status)}`}>
                        {reservation.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Calendar className="w-4 h-4" />
                        <span>{formatDate(reservation.booked_for)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-600">
                        <Clock className="w-4 h-4" />
                        <span>{formatTime(reservation.booked_for)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-600">
                        <Users className="w-4 h-4" />
                        <span>{reservation.party_size} guests</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-600">
                        <MapPin className="w-4 h-4" />
                        <span className="text-xs">{reservation.mode === 'online' ? 'Online' : 'In-Person'}</span>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                waitlist.map((entry) => (
                  <div
                    key={entry.id}
                    onClick={() => setSelectedItem(entry)}
                    className={`bg-white rounded-lg shadow p-4 cursor-pointer transition-all ${
                      selectedItem?.id === entry.id ? 'ring-2 ring-blue-500' : 'hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold text-blue-600">#{entry.position}</span>
                          <h3 className="font-semibold text-gray-900">{entry.customer_name}</h3>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">{entry.customer_mobile}</p>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(entry.status)}`}>
                        {entry.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-sm">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Users className="w-4 h-4" />
                        <span>{entry.party_size} guests</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-600">
                        <Clock className="w-4 h-4" />
                        <span>~{entry.estimated_wait_time} min</span>
                      </div>
                    </div>

                    <div className="mt-2 text-xs text-gray-500">
                      Added: {formatDateTime(entry.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Details */}
          <div className="lg:sticky lg:top-6 lg:self-start">
            {!selectedItem ? (
              <div className="bg-white rounded-lg shadow p-12 text-center">
                {activeTab === 'reservations' ? (
                  <>
                    <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Select a Reservation</h3>
                    <p className="text-gray-600">Click on a reservation to view details and manage status</p>
                  </>
                ) : (
                  <>
                    <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Select a Waitlist Entry</h3>
                    <p className="text-gray-600">Click on an entry to view details and manage status</p>
                  </>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow overflow-hidden">
                {/* Header */}
                <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 text-white">
                  <h2 className="text-2xl font-bold">{isReservation(selectedItem) ? (selectedItem.customer_name || selectedItem.guest_name) : selectedItem.customer_name}</h2>
                  <p className="text-blue-100 mt-1">
                    {isReservation(selectedItem) 
                      ? `${formatDate(selectedItem.booked_for)} at ${formatTime(selectedItem.booked_for)}`
                      : `Position #${(selectedItem as WaitlistEntry).position} in queue`
                    }
                  </p>
                </div>

                <div className="p-6 space-y-6">
                  {/* Customer Info */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Customer Information</h3>
                    <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-900">
                          {isReservation(selectedItem) ? (selectedItem.customer_name || selectedItem.guest_name) : selectedItem.customer_name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-900">
                          {isReservation(selectedItem) ? (selectedItem.customer_mobile || selectedItem.guest_phone || 'N/A') : selectedItem.customer_mobile}
                        </span>
                      </div>
                      {isReservation(selectedItem) && selectedItem.customer_email && (
                        <div className="flex items-center gap-2">
                          <span className="text-gray-600 text-sm">{selectedItem.customer_email}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Details */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Details</h3>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Party Size:</span>
                        <span className="font-medium text-gray-900">{selectedItem.party_size} guests</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Status:</span>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${getStatusColor(selectedItem.status)}`}>
                          {selectedItem.status}
                        </span>
                      </div>
                      {isReservation(selectedItem) ? (
                        <>
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Source:</span>
                            <span className="font-medium text-gray-900">
                              {selectedItem.mode === 'online' ? 'Online Booking' : 'In-Person'}
                            </span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Created:</span>
                            <span className="font-medium text-gray-900">{formatDateTime(selectedItem.created_at)}</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Wait Time:</span>
                            <span className="font-medium text-gray-900">~{(selectedItem as WaitlistEntry).estimated_wait_time} minutes</span>
                          </div>
                          <div className="flex justify-between text-sm">
                            <span className="text-gray-600">Queue Position:</span>
                            <span className="font-medium text-gray-900">#{(selectedItem as WaitlistEntry).position}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Special Requests */}
                  {isReservation(selectedItem) && selectedItem.special_requests && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900 mb-3">Special Requests</h3>
                      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                        <p className="text-sm text-gray-700">{selectedItem.special_requests}</p>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Quick Actions</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {isReservation(selectedItem) ? (
                        <>
                          <button className="flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
                            <CheckCircle className="w-4 h-4" />
                            Confirm
                          </button>
                          <button className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
                            <Users className="w-4 h-4" />
                            Seat
                          </button>
                          <button className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors">
                            <AlertCircle className="w-4 h-4" />
                            No Show
                          </button>
                          <button className="flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">
                            <XCircle className="w-4 h-4" />
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button className="flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors col-span-2">
                            <CheckCircle className="w-4 h-4" />
                            Seat Customer
                          </button>
                          <button className="flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors col-span-2">
                            <XCircle className="w-4 h-4" />
                            Remove from Queue
                          </button>
                        </>
                      )}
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

 