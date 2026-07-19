import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { reservationAPI, sessionAPI } from '../lib/api';
import { 
  Calendar, 
  Users, 
  Clock, 
  Utensils, 
  Sparkles, 
  MapPin, 
  CheckCircle,
  AlertCircle,
  LogIn,
  Layers,
  Info
} from 'lucide-react';

interface Slot {
  time: string;
  available: boolean;
  remaining_tables: number;
}

export default function ReservationPage() {
  const { isAuthenticated, user } = useAuthStore();
  const navigate = useNavigate();

  // Core Booking Info
  const [date, setDate] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [branchId, setBranchId] = useState<string>('');
  
  // Slots & Loading
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  // Table grid state
  const [tables, setTables] = useState<any[]>([]);
  const [selectedTable, setSelectedTable] = useState<any | null>(null);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [tablesError, setTablesError] = useState<string | null>(null);

  // Preference details
  const [tablePreference, setTablePreference] = useState('any');
  const [specialOccasion, setSpecialOccasion] = useState('none');
  const [specialRequests, setSpecialRequests] = useState('');
  
  // Submission
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [successReservation, setSuccessReservation] = useState<any | null>(null);

  // Load tables for selected slot
  useEffect(() => {
    if (date && selectedSlot && partySize && branchId) {
      loadTablesForSlot();
    } else {
      setTables([]);
      setSelectedTable(null);
    }
  }, [date, selectedSlot, partySize, branchId]);

  const loadTablesForSlot = async () => {
    setTablesLoading(true);
    setTablesError(null);
    setSelectedTable(null);
    try {
      const res = await sessionAPI.getRestaurantTables({
        date,
        time: selectedSlot,
        party_size: partySize,
      });
      setTables(res.data?.data || []);
    } catch (err: any) {
      console.error('Failed to load tables:', err);
      setTablesError('Failed to load table layout for the selected slot.');
    } finally {
      setTablesLoading(false);
    }
  };

  const getTableByUI = (uiId: string): any | undefined => {
    const mapping: Record<string, string> = {
      'T-01': '1',
      'T-02': '2',
      'T-03': '3',
      'T-04': '4',
      'T-05': '5',
      'T-06': '6',
      'T-07': '7',
      'T-08': '8',
      'T-09': '9',
      'T-10': '10',
      'VIP-1': '13',
      'T-11': '11',
    };
    const targetNum = mapping[uiId];
    if (!targetNum) return undefined;
    return tables.find((t) => String(t.table_number) === targetNum);
  };

  const handleTableClick = (uiId: string) => {
    const tbl = getTableByUI(uiId);
    if (!tbl) return;

    if (tbl.status !== 'available') {
      let msg = 'This table is not available.';
      if (tbl.status === 'in_use') msg = 'This table is currently occupied by a dine-in guest.';
      if (tbl.status === 'reserved') msg = 'This table is already reserved for this slot.';
      if (tbl.status === 'restricted') {
        if (tbl.restriction_reason === 'capacity') msg = `This table capacity (${tbl.capacity}) is too small for your party of ${partySize}.`;
        else if (tbl.restriction_reason === 'wastage') msg = `Seat wastage policy: Table capacity (${tbl.capacity}) is too large for your party of ${partySize}.`;
      }
      setTablesError(msg);
      return;
    }

    setSelectedTable(tbl);
    setTablesError(null);
  };

  const getTableFill = (tbl: any, isSelected: boolean) => {
    if (!tbl) return 'rgba(0, 0, 0, 0.02)';
    if (isSelected) return 'rgba(0, 77, 54, 0.15)'; // Primary green transparent glow
    if (tbl.status === 'restricted') return 'rgba(0, 0, 0, 0.01)'; // Muted
    if (tbl.status === 'in_use') return 'rgba(220, 56, 72, 0.15)'; // Red tint
    if (tbl.status === 'reserved') return 'rgba(197, 168, 128, 0.15)'; // Gold/Orange tint
    return 'rgba(46, 204, 113, 0.15)'; // Green tint
  };

  const getTableStroke = (tbl: any, isSelected: boolean) => {
    if (!tbl) return 'rgba(0,0,0,0.1)';
    if (isSelected) return 'var(--primary)';
    if (tbl.status === 'restricted') return 'rgba(0,0,0,0.05)';
    if (tbl.status === 'in_use') return 'var(--danger)';
    if (tbl.status === 'reserved') return 'var(--accent)';
    return 'var(--success)';
  };

  // Retrieve active branch ID from restaurant tables on mount
  useEffect(() => {
    async function fetchDefaultBranch() {
      try {
        const res = await sessionAPI.getRestaurantTables();
        const tablesList = res.data.data || [];
        // Find a table with a valid branch_id
        const firstWithBranch = tablesList.find((t: any) => t.branch_id);
        if (firstWithBranch) {
          setBranchId(firstWithBranch.branch_id);
        } else {
          // Fallback placeholder UUID if no branch exists in tables
          setBranchId('00000000-0000-0000-0000-000000000001');
        }
      } catch (err) {
        console.error('Failed to load branches:', err);
        setBranchId('00000000-0000-0000-0000-000000000001'); // Fallback
      }
    }
    fetchDefaultBranch();
    
    // Set default date to tomorrow
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setDate(tomorrow.toISOString().split('T')[0]);
  }, []);

  // Fetch slots whenever Date, Party Size, or Branch changes
  useEffect(() => {
    if (date && partySize && branchId) {
      fetchSlots();
    }
  }, [date, partySize, branchId]);

  const fetchSlots = async () => {
    if (partySize >= 20) {
      setSlotsError('For gatherings of 20 or more, please book through our Banquet Hall portal.');
      setSlots([]);
      return;
    }

    setLoadingSlots(true);
    setSlotsError(null);
    setSelectedSlot('');

    try {
      const res = await reservationAPI.getAvailableSlots({
        branch_id: branchId,
        date: date,
        party_size: partySize,
      });
      setSlots(res.data.data || []);
    } catch (err: any) {
      console.error('Failed to load reservation slots:', err);
      setSlotsError('Unable to load available slots for this date. Please choose another.');
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/reserve' } } });
      return;
    }

    if (!selectedSlot) {
      setBookingError('Please choose a time slot.');
      return;
    }

    setBookingLoading(true);
    setBookingError(null);

    try {
      const payload = {
        branch_id: branchId,
        date,
        time: selectedSlot,
        party_size: partySize,
        table_preference: tablePreference,
        special_occasion: specialOccasion,
        special_requests: specialRequests || undefined,
        booking_type: 'online',
        preferred_table_id: selectedTable ? selectedTable.id : undefined,
      };

      const res = await reservationAPI.createReservation(payload);
      setSuccessReservation(res.data.data);
    } catch (err: any) {
      console.error('Reservation creation failed:', err);
      setBookingError(
        err.response?.data?.error?.message || 
        'This slot has just been booked by another customer. Please fetch slots again and select an alternate time.'
      );
    } finally {
      setBookingLoading(false);
    }
  };

  if (successReservation) {
    return (
      <div style={{ maxWidth: '600px', margin: '40px auto', width: '100%' }}>
        <div className="glass-panel animate-fade-in" style={{ padding: '40px', textAlign: 'center' }}>
          <div style={{ color: 'var(--success)', marginBottom: '24px' }}>
            <CheckCircle size={64} style={{ margin: '0 auto' }} />
          </div>
          <h2 style={{ fontSize: '2.2rem', marginBottom: '10px' }}>Table Reserved!</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '30px' }}>
            Your table reservation has been successfully booked.
          </p>

          <div style={{ 
            background: 'rgba(0, 77, 54, 0.03)', 
            border: '1px solid var(--border-glass)', 
            borderRadius: 'var(--radius-md)', 
            padding: '24px', 
            textAlign: 'left',
            marginBottom: '30px',
            fontSize: '0.95rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Reservation Code:</span>
              <strong style={{ color: 'var(--primary)' }}>{successReservation.reservation_number}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Date & Time:</span>
              <span style={{ fontWeight: '500' }}>{date} at {selectedSlot}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Party Size:</span>
              <span style={{ fontWeight: '500' }}>{partySize} Guests</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Preference / Occasion:</span>
              <span style={{ fontWeight: '500', textTransform: 'capitalize' }}>
                {tablePreference} / {specialOccasion !== 'none' ? specialOccasion : 'Casual Dining'}
              </span>
            </div>
          </div>

          <div style={{ 
            background: 'rgba(0, 77, 54, 0.03)', 
            border: '1px solid var(--border-glass)', 
            borderRadius: 'var(--radius-md)', 
            padding: '16px', 
            textAlign: 'left',
            marginBottom: '30px',
            fontSize: '0.85rem',
            color: 'var(--text-secondary)'
          }}>
            <div style={{ display: 'flex', gap: '10px' }}>
              <Clock size={16} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: '2px' }} />
              <p>
                <strong>Arrival Note:</strong> Please arrive on time. We hold reservations for exactly 15 minutes before releasing standard tables.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
            <button onClick={() => navigate('/dashboard')} className="btn btn-primary">
              View in Dashboard
            </button>
            <button onClick={() => setSuccessReservation(null)} className="btn btn-secondary">
              Book Another Table
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div className="glass-panel animate-fade-in" style={{ padding: '40px' }}>
        <h2 style={{ fontSize: '2.2rem', marginBottom: '8px', fontFamily: 'var(--font-display)', textAlign: 'center' }}>Book a Table</h2>
        <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '40px', fontSize: '0.95rem' }}>
          Schedule standard dining reservations for groups up to 19 guests.
        </p>

        <form onSubmit={handleBookingSubmit}>
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '25px' }}>
            
            {/* Date Selection */}
            <div className="form-group" style={{ flex: '1 1 250px', marginBottom: 0 }}>
              <label className="form-label">Select Date</label>
              <div style={{ position: 'relative' }}>
                <Calendar size={18} style={{ 
                  position: 'absolute', 
                  left: '14px', 
                  top: '50%', 
                  transform: 'translateY(-50%)', 
                  color: 'var(--text-muted)' 
                }} />
                <input
                  type="date"
                  className="form-input"
                  style={{ paddingLeft: '44px' }}
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>
            </div>

            {/* Guest Count Selector */}
            <div className="form-group" style={{ flex: '1 1 250px', marginBottom: 0 }}>
              <label className="form-label">Number of Guests</label>
              <div style={{ position: 'relative' }}>
                <Users size={18} style={{ 
                  position: 'absolute', 
                  left: '14px', 
                  top: '50%', 
                  transform: 'translateY(-50%)', 
                  color: 'var(--text-muted)' 
                }} />
                <select
                  className="form-input"
                  style={{ paddingLeft: '44px' }}
                  value={partySize}
                  onChange={(e) => setPartySize(Number(e.target.value))}
                >
                  {[...Array(19)].map((_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1} {i + 1 === 1 ? 'Guest' : 'Guests'}
                    </option>
                  ))}
                  <option value={20}>20+ Guests (Redirect to Banquet)</option>
                </select>
              </div>
            </div>

          </div>

          {/* Time Slot Picker */}
          <div style={{ marginBottom: '30px' }}>
            <label className="form-label" style={{ marginBottom: '12px', display: 'block' }}>Available Slots</label>
            
            {loadingSlots ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                <div className="spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
                <span>Checking real-time table availability...</span>
              </div>
            ) : slotsError ? (
              <div style={{ 
                background: 'rgba(231, 76, 60, 0.1)', 
                border: '1px solid var(--danger)', 
                borderRadius: 'var(--radius-md)', 
                padding: '12px 16px',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}>
                <AlertCircle size={20} style={{ color: 'var(--danger)', flexShrink: 0 }} />
                <span>{slotsError}</span>
              </div>
            ) : slots.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                No tables available for the selected guest count on this date.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: '12px' }}>
                {slots.map((slot) => (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={!slot.available}
                    onClick={() => setSelectedSlot(slot.time)}
                    style={{
                      padding: '12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid',
                      borderColor: !slot.available 
                        ? 'transparent' 
                        : selectedSlot === slot.time 
                          ? 'var(--primary)' 
                          : 'var(--border-glass)',
                      background: !slot.available
                        ? 'rgba(0, 0, 0, 0.02)'
                        : selectedSlot === slot.time
                          ? 'rgba(0, 77, 54, 0.08)'
                          : 'rgba(255, 255, 255, 0.5)',
                      color: !slot.available
                        ? 'var(--text-muted)'
                        : selectedSlot === slot.time
                          ? 'var(--primary)'
                          : 'var(--text-primary)',
                      cursor: slot.available ? 'pointer' : 'not-allowed',
                      opacity: slot.available ? 1 : 0.4,
                      transition: 'var(--transition-fast)',
                      fontWeight: selectedSlot === slot.time ? '700' : '500',
                      fontSize: '0.9rem'
                    }}
                  >
                    <div>{slot.time}</div>
                    <div style={{ fontSize: '0.7rem', opacity: 0.8, marginTop: '2px' }}>
                      {slot.available ? `${slot.remaining_tables} left` : 'Full'}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Floor Plan Table Selection */}
          {selectedSlot && (
            <div style={{ marginBottom: '30px', borderTop: '1px solid var(--border-glass)', paddingTop: '25px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <label className="form-label" style={{ marginBottom: 0 }}>Select a Table (Optional)</label>
                {selectedTable && (
                  <span style={{ fontSize: '0.85rem', color: 'var(--success)', fontWeight: 'bold' }}>
                    Selected: Table {selectedTable.table_number} ({selectedTable.section})
                  </span>
                )}
              </div>

              {tablesLoading ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)', fontSize: '0.9rem', padding: '20px 0' }}>
                  <div className="spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
                  <span>Loading table layout...</span>
                </div>
              ) : tablesError ? (
                <div style={{ 
                  background: 'rgba(231, 76, 60, 0.08)', 
                  border: '1px solid var(--danger)', 
                  borderRadius: 'var(--radius-md)', 
                  padding: '12px 16px',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                  marginBottom: '15px'
                }}>
                  <span>{tablesError}</span>
                </div>
              ) : null}

              {tables.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                  {/* Legend */}
                  <div style={{ 
                    display: 'flex', 
                    gap: '15px', 
                    flexWrap: 'wrap', 
                    background: 'rgba(255,255,255,0.01)', 
                    padding: '10px 15px', 
                    borderRadius: 'var(--radius-sm)', 
                    border: '1px solid var(--border-glass)',
                    fontSize: '0.75rem',
                    justifyContent: 'center'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(46, 204, 113, 0.15)', border: '1px solid var(--success)' }} />
                      <span style={{ color: 'var(--text-secondary)' }}>Available</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(255, 159, 67, 0.15)', border: '1px solid #ff9f43' }} />
                      <span style={{ color: 'var(--text-secondary)' }}>Reserved</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(220, 56, 72, 0.15)', border: '1px solid var(--danger)' }} />
                      <span style={{ color: 'var(--text-secondary)' }}>Occupied</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'rgba(255,255,255,0.01)', border: '1px solid rgba(255,255,255,0.05)' }} />
                      <span style={{ color: 'var(--text-muted)' }}>Restricted</span>
                    </div>
                  </div>

                  {/* SVG Floorplan Map */}
                  <div style={{ 
                    border: '1px solid var(--border-glass)', 
                    borderRadius: 'var(--radius-md)', 
                    overflow: 'hidden', 
                    background: 'rgba(0,0,0,0.2)', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center', 
                    padding: '20px' 
                  }}>
                    <svg 
                      viewBox="0 0 450 350" 
                      style={{ width: '100%', maxHeight: '280px' }}
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      {/* Section Boundaries & Labels */}
                      <rect x="10" y="10" width="430" height="330" rx="15" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="2" strokeDasharray="6 4" />
                      
                      <text x="70" y="30" fill="rgba(255,255,255,0.2)" fontSize="10" fontWeight="bold" fontFamily="Outfit">OUTDOOR AREA</text>
                      <text x="70" y="150" fill="rgba(255,255,255,0.2)" fontSize="10" fontWeight="bold" fontFamily="Outfit">INDOOR DINING</text>
                      <text x="30" y="270" fill="rgba(255,255,255,0.2)" fontSize="10" fontWeight="bold" fontFamily="Outfit">PRIVATE ROOM</text>
                      <text x="350" y="270" fill="rgba(255,255,255,0.2)" fontSize="10" fontWeight="bold" fontFamily="Outfit">COUNTER / POS</text>

                      <line x1="10" y1="120" x2="440" y2="120" stroke="rgba(255,255,255,0.05)" strokeWidth="2" />
                      <line x1="220" y1="240" x2="220" y2="340" stroke="rgba(255,255,255,0.05)" strokeWidth="2" />

                      {/* T-01 */}
                      <g onClick={() => handleTableClick('T-01')} style={{ cursor: getTableByUI('T-01')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <circle cx="50" cy="70" r="18" fill={getTableFill(getTableByUI('T-01'), selectedTable?.table_number === '1')} stroke={getTableStroke(getTableByUI('T-01'), selectedTable?.table_number === '1')} strokeWidth="1.5" />
                        <text x="50" y="73" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-01</text>
                        <text x="50" y="98" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                      </g>

                      {/* T-02 */}
                      <g onClick={() => handleTableClick('T-02')} style={{ cursor: getTableByUI('T-02')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <circle cx="120" cy="70" r="18" fill={getTableFill(getTableByUI('T-02'), selectedTable?.table_number === '2')} stroke={getTableStroke(getTableByUI('T-02'), selectedTable?.table_number === '2')} strokeWidth="1.5" />
                        <text x="120" y="73" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-02</text>
                        <text x="120" y="98" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                      </g>

                      {/* T-03 */}
                      <g onClick={() => handleTableClick('T-03')} style={{ cursor: getTableByUI('T-03')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <rect x="180" y="52" width="48" height="36" rx="6" fill={getTableFill(getTableByUI('T-03'), selectedTable?.table_number === '3')} stroke={getTableStroke(getTableByUI('T-03'), selectedTable?.table_number === '3')} strokeWidth="1.5" />
                        <text x="204" y="73" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-03</text>
                        <text x="204" y="98" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">6 Seats</text>
                      </g>

                      {/* T-04 */}
                      <g onClick={() => handleTableClick('T-04')} style={{ cursor: getTableByUI('T-04')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <rect x="260" y="52" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-04'), selectedTable?.table_number === '4')} stroke={getTableStroke(getTableByUI('T-04'), selectedTable?.table_number === '4')} strokeWidth="1.5" />
                        <text x="278" y="73" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-04</text>
                        <text x="278" y="98" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                      </g>

                      {/* T-05 */}
                      <g onClick={() => handleTableClick('T-05')} style={{ cursor: getTableByUI('T-05')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <rect x="330" y="52" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-05'), selectedTable?.table_number === '5')} stroke={getTableStroke(getTableByUI('T-05'), selectedTable?.table_number === '5')} strokeWidth="1.5" />
                        <text x="348" y="73" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-05</text>
                        <text x="348" y="98" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                      </g>

                      {/* T-06 */}
                      <g onClick={() => handleTableClick('T-06')} style={{ cursor: getTableByUI('T-06')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <rect x="50" y="160" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-06'), selectedTable?.table_number === '6')} stroke={getTableStroke(getTableByUI('T-06'), selectedTable?.table_number === '6')} strokeWidth="1.5" />
                        <text x="68" y="181" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-06</text>
                        <text x="68" y="206" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                      </g>

                      {/* T-07 */}
                      <g onClick={() => handleTableClick('T-07')} style={{ cursor: getTableByUI('T-07')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <circle cx="140" cy="178" r="18" fill={getTableFill(getTableByUI('T-07'), selectedTable?.table_number === '7')} stroke={getTableStroke(getTableByUI('T-07'), selectedTable?.table_number === '7')} strokeWidth="1.5" />
                        <text x="140" y="181" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-07</text>
                        <text x="140" y="206" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                      </g>

                      {/* T-08 */}
                      <g onClick={() => handleTableClick('T-08')} style={{ cursor: getTableByUI('T-08')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <rect x="200" y="160" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-08'), selectedTable?.table_number === '8')} stroke={getTableStroke(getTableByUI('T-08'), selectedTable?.table_number === '8')} strokeWidth="1.5" />
                        <text x="218" y="181" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-08</text>
                        <text x="218" y="206" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                      </g>

                      {/* T-09 */}
                      <g onClick={() => handleTableClick('T-09')} style={{ cursor: getTableByUI('T-09')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <circle cx="280" cy="178" r="18" fill={getTableFill(getTableByUI('T-09'), selectedTable?.table_number === '9')} stroke={getTableStroke(getTableByUI('T-09'), selectedTable?.table_number === '9')} strokeWidth="1.5" />
                        <text x="280" y="181" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-09</text>
                        <text x="280" y="206" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">2 Seats</text>
                      </g>

                      {/* T-10 */}
                      <g onClick={() => handleTableClick('T-10')} style={{ cursor: getTableByUI('T-10')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <rect x="330" y="160" width="70" height="36" rx="6" fill={getTableFill(getTableByUI('T-10'), selectedTable?.table_number === '10')} stroke={getTableStroke(getTableByUI('T-10'), selectedTable?.table_number === '10')} strokeWidth="1.5" />
                        <text x="365" y="181" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-10</text>
                        <text x="365" y="206" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">8 Seats</text>
                      </g>

                      {/* VIP-1 */}
                      <g onClick={() => handleTableClick('VIP-1')} style={{ cursor: getTableByUI('VIP-1')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <circle cx="90" cy="285" r="24" fill={getTableFill(getTableByUI('VIP-1'), selectedTable?.table_number === '13')} stroke={getTableStroke(getTableByUI('VIP-1'), selectedTable?.table_number === '13')} strokeWidth="1.5" />
                        <text x="90" y="288" fill="var(--text-primary)" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">VIP-1</text>
                        <text x="90" y="322" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">10 Seats</text>
                      </g>

                      {/* T-11 */}
                      <g onClick={() => handleTableClick('T-11')} style={{ cursor: getTableByUI('T-11')?.status === 'available' ? 'pointer' : 'not-allowed' }}>
                        <rect x="180" y="267" width="36" height="36" rx="6" fill={getTableFill(getTableByUI('T-11'), selectedTable?.table_number === '11')} stroke={getTableStroke(getTableByUI('T-11'), selectedTable?.table_number === '11')} strokeWidth="1.5" />
                        <text x="198" y="288" fill="var(--text-primary)" fontSize="9" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">T-11</text>
                        <text x="198" y="313" fill="var(--text-muted)" fontSize="8" textAnchor="middle" fontFamily="Outfit">4 Seats</text>
                      </g>

                      {/* Entry & Kitchen Markers */}
                      <path d="M 220,335 L 260,335" stroke="var(--primary)" strokeWidth="4" />
                      <text x="240" y="327" fill="var(--primary)" fontSize="7" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">ENTRY</text>

                      <rect x="350" y="295" width="80" height="35" fill="rgba(255,255,255,0.03)" stroke="var(--border-glass)" rx="4" />
                      <text x="390" y="316" fill="var(--text-muted)" fontSize="8" fontWeight="bold" textAnchor="middle" fontFamily="Outfit">KITCHEN</text>
                    </svg>
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={{ borderTop: '1px solid var(--border-glass)', paddingTop: '25px', marginTop: '25px' }}>
            <h4 style={{ fontSize: '1.1rem', marginBottom: '15px', fontFamily: 'var(--font-display)' }}>Dining Preferences</h4>
            
            <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '25px' }}>
              {/* Seating Preference */}
              <div className="form-group" style={{ flex: '1 1 250px' }}>
                <label className="form-label">Seating Section Preference</label>
                <div style={{ position: 'relative' }}>
                  <Layers size={18} style={{ 
                    position: 'absolute', 
                    left: '14px', 
                    top: '50%', 
                    transform: 'translateY(-50%)', 
                    color: 'var(--text-muted)' 
                  }} />
                  <select
                    className="form-input"
                    style={{ paddingLeft: '44px' }}
                    value={tablePreference}
                    onChange={(e) => setTablePreference(e.target.value)}
                  >
                    <option value="any">Any Available Table</option>
                    <option value="window">Window Seating</option>
                    <option value="booth">Booth Seating</option>
                    <option value="outdoor">Outdoor Terrace</option>
                    <option value="quiet">Quiet Corner</option>
                  </select>
                </div>
              </div>

              {/* Special Occasions */}
              <div className="form-group" style={{ flex: '1 1 250px' }}>
                <label className="form-label">Occasion Category</label>
                <div style={{ position: 'relative' }}>
                  <Sparkles size={18} style={{ 
                    position: 'absolute', 
                    left: '14px', 
                    top: '50%', 
                    transform: 'translateY(-50%)', 
                    color: 'var(--text-muted)' 
                  }} />
                  <select
                    className="form-input"
                    style={{ paddingLeft: '44px' }}
                    value={specialOccasion}
                    onChange={(e) => setSpecialOccasion(e.target.value)}
                  >
                    <option value="none">Casual Meal (No Occasion)</option>
                    <option value="birthday">Birthday Celebration</option>
                    <option value="anniversary">Wedding Anniversary</option>
                    <option value="business">Business Meeting</option>
                    <option value="date">Date Night</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Special Requests */}
            <div className="form-group" style={{ marginBottom: '30px' }}>
              <label className="form-label">Special Accommodations / Dietary Notes</label>
              <textarea
                className="form-input"
                style={{ minHeight: '80px', resize: 'vertical' }}
                placeholder="High-chair needed for toddler, wheelchair accessibility request, gluten allergies, etc."
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
              ></textarea>
            </div>
          </div>

          {bookingError && (
            <div style={{ 
              background: 'rgba(231, 76, 60, 0.1)', 
              border: '1px solid var(--danger)', 
              borderRadius: 'var(--radius-md)', 
              padding: '12px 16px', 
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: 'var(--text-primary)',
              fontSize: '0.9rem'
            }}>
              <AlertCircle size={20} style={{ color: 'var(--danger)', flexShrink: 0 }} />
              <span>{bookingError}</span>
            </div>
          )}

          {/* Action Button */}
          {!isAuthenticated ? (
            <div style={{ textAlign: 'center' }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '15px' }}>
                You must login to confirm your table reservation.
              </p>
              <button
                type="button"
                onClick={() => navigate('/login', { state: { from: { pathname: '/reserve' } } })}
                className="btn btn-primary"
                style={{ width: '100%', padding: '14px 0' }}
              >
                <LogIn size={16} />
                <span>Log In to Secure Booking</span>
              </button>
            </div>
          ) : (
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '14px 0' }}
              disabled={bookingLoading || loadingSlots || !selectedSlot}
            >
              {bookingLoading ? (
                <div className="spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
              ) : (
                <span>Confirm Table Reservation</span>
              )}
            </button>
          )}

        </form>
      </div>
    </div>
  );
}
