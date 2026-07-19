import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { reservationAPI, sessionAPI } from '../lib/api';
import { 
  Award, 
  Calendar, 
  Users, 
  DollarSign, 
  Sparkles, 
  CheckCircle,
  AlertCircle,
  LogIn,
  Check
} from 'lucide-react';

interface Slot {
  time: string;
  available: boolean;
  remaining_tables: number;
}

const CATERING_MENUS = [
  {
    id: 'standard',
    name: 'Silver Classic Catering',
    price: 1500,
    description: '3 Appetizers, 2 Mains (Veg/Non-Veg), 2 Desserts, and soft drinks. Perfect for casual birthday parties and family reunions.',
    highlights: ['Includes soft drink bar', 'Standard banquet hall decorations', 'Traditional table setup']
  },
  {
    id: 'premium',
    name: 'Gold Grand Catering',
    price: 2500,
    description: '5 Appetizers, 4 Mains, 3 Desserts, customized mocktail bar. Ideal for corporate seminars, anniversaries, and grand reunions.',
    highlights: ['Includes premium mocktails', 'Custom floral decorations', 'Luxury tablecloths & centerpieces', 'Dedicated hall service coordinator']
  },
  {
    id: 'luxury',
    name: 'Platinum Royal Catering',
    price: 3500,
    description: '7 Appetizers, 5 Premium Mains (Sea Bass, Lamb chops option), 4 Desserts, live pasta counter, signature cocktail/mocktail bar. Recommended for weddings and premium corporate galas.',
    highlights: ['Signature mocktail & cocktail bar', 'Royal themed premium decoration', 'Live chef culinary counter', 'VIP table service & guest valet parking']
  }
];

export default function BanquetPage() {
  const { isAuthenticated, user } = useAuthStore();
  const navigate = useNavigate();

  // Booking Info
  const [date, setDate] = useState('');
  const [partySize, setPartySize] = useState(30);
  const [branchId, setBranchId] = useState<string>('');
  
  // Slots checking
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  // Custom Event Details
  const [selectedMenuId, setSelectedMenuId] = useState('premium');
  const [occasion, setOccasion] = useState('birthday');
  const [specialRequests, setSpecialRequests] = useState('');

  // Submission
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [successReservation, setSuccessReservation] = useState<any | null>(null);

  // Retrieve active branch ID from restaurant tables on mount
  useEffect(() => {
    async function fetchDefaultBranch() {
      try {
        const res = await sessionAPI.getRestaurantTables();
        const tablesList = res.data.data || [];
        const firstWithBranch = tablesList.find((t: any) => t.branch_id);
        if (firstWithBranch) {
          setBranchId(firstWithBranch.branch_id);
        } else {
          setBranchId('00000000-0000-0000-0000-000000000001');
        }
      } catch (err) {
        console.error('Failed to load branches:', err);
        setBranchId('00000000-0000-0000-0000-000000000001');
      }
    }
    fetchDefaultBranch();

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 3); // Banquets usually booked at least 3 days in advance
    setDate(tomorrow.toISOString().split('T')[0]);
  }, []);

  // Fetch slots whenever Date, Party Size, or Branch changes
  useEffect(() => {
    if (date && partySize && branchId) {
      fetchBanquetSlots();
    }
  }, [date, partySize, branchId]);

  const fetchBanquetSlots = async () => {
    if (partySize < 20 || partySize > 200) {
      setSlotsError('Banquet Hall reservations are strictly for gatherings between 20 and 200 guests.');
      setSlots([]);
      return;
    }

    setLoadingSlots(true);
    setSlotsError(null);
    setSelectedSlot('');

    try {
      // Backend automatically checks table 99 and restricts to lunch/dinner if party_size >= 20
      const res = await reservationAPI.getAvailableSlots({
        branch_id: branchId,
        date: date,
        party_size: partySize,
      });
      
      // Safety filter: ensure only lunch (11:30) and dinner (18:30) slots are shown
      const fetchedSlots = res.data.data || [];
      const banquetOnlySlots = fetchedSlots.filter((s: Slot) => s.time === '11:30' || s.time === '18:30');
      setSlots(banquetOnlySlots);
    } catch (err: any) {
      console.error('Failed to load banquet slots:', err);
      setSlotsError('Unable to check Banquet Hall availability for this date. Please choose another.');
    } finally {
      setLoadingSlots(false);
    }
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/banquet' } } });
      return;
    }

    if (!selectedSlot) {
      setBookingError('Please select an event slot (Lunch or Dinner).');
      return;
    }

    setBookingLoading(true);
    setBookingError(null);

    const activeMenu = CATERING_MENUS.find((m) => m.id === selectedMenuId);
    const estimatedCost = (activeMenu?.price || 0) * partySize;

    try {
      const payload = {
        branch_id: branchId,
        date,
        time: selectedSlot,
        party_size: partySize,
        table_preference: 'banquet_hall',
        special_occasion: occasion,
        special_requests: specialRequests || undefined,
        booking_type: 'banquet',
        is_banquet: true,
        online_preferences: {
          catering_menu_selected: selectedMenuId,
          menu_price_per_head: activeMenu?.price || 0,
          estimated_banquet_cost: estimatedCost
        }
      };

      const res = await reservationAPI.createReservation(payload);
      setSuccessReservation(res.data.data);
    } catch (err: any) {
      console.error('Banquet booking failed:', err);
      setBookingError(
        err.response?.data?.error?.message || 
        'The Banquet Hall is already reserved for this slot on the selected date. Please choose another date or slot.'
      );
    } finally {
      setBookingLoading(false);
    }
  };

  const selectedMenu = CATERING_MENUS.find((m) => m.id === selectedMenuId) || CATERING_MENUS[1];
  const estimatedTotalCost = selectedMenu.price * partySize;

  if (successReservation) {
    return (
      <div style={{ maxWidth: '650px', margin: '40px auto', width: '100%' }}>
        <div className="glass-panel animate-fade-in" style={{ padding: '40px', textAlign: 'center' }}>
          <div style={{ color: 'var(--accent)', marginBottom: '24px' }}>
            <Award size={64} style={{ margin: '0 auto', filter: 'drop-shadow(0 0 10px var(--accent-glow))' }} />
          </div>
          <h2 style={{ fontSize: '2.2rem', marginBottom: '10px' }}>Banquet Hall Booked!</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '30px' }}>
            Your event reservation is confirmed. Reference ID: <strong style={{ color: 'var(--accent)' }}>{successReservation.reservation_number}</strong>
          </p>

          <div style={{ 
            background: 'rgba(255,255,255,0.02)', 
            border: '1px solid var(--border-glass)', 
            borderRadius: 'var(--radius-md)', 
            padding: '24px', 
            textAlign: 'left',
            marginBottom: '30px',
            fontSize: '0.95rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Event Type:</span>
              <span style={{ fontWeight: '600', textTransform: 'capitalize' }}>{occasion} Reception</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Date & Slot:</span>
              <span style={{ fontWeight: '500' }}>{date} at {selectedSlot === '11:30' ? 'Lunch Slot (11:30 AM - 3:30 PM)' : 'Dinner Slot (6:30 PM - 10:30 PM)'}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Guaranteed Guests:</span>
              <span style={{ fontWeight: '500' }}>{partySize} guests</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Catering Tier Selected:</span>
              <span style={{ fontWeight: '500' }}>{selectedMenu.name}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-glass)', paddingTop: '10px', marginTop: '10px' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: '600' }}>Estimated Quote:</span>
              <strong style={{ color: 'var(--accent)', fontSize: '1.1rem' }}>₹{estimatedTotalCost.toLocaleString()}</strong>
            </div>
          </div>

          <div style={{ 
            background: 'rgba(138, 75, 255, 0.05)', 
            border: '1px solid rgba(138, 75, 255, 0.2)', 
            borderRadius: 'var(--radius-md)', 
            padding: '16px', 
            textAlign: 'left',
            marginBottom: '30px',
            fontSize: '0.85rem',
            color: 'var(--text-secondary)'
          }}>
            <p>
              <strong>Event Policy:</strong> Banquet hall bookings have a 4-hour reservation window. A sales coordinator will call you within 24 hours at <strong>{user?.mobile || 'your phone number'}</strong> to finalize custom requests, seating configurations, and decoration styles.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
            <button onClick={() => navigate('/dashboard')} className="btn btn-accent">
              Go to Dashboard
            </button>
            <button onClick={() => setSuccessReservation(null)} className="btn btn-secondary">
              Book Another Event
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Banquet Hall Hero Banner with Image */}
      <div className="glass-panel animate-fade-in banquet-hero">
        {/* Background Image */}
        <img 
          src="/assets/banquet_hall.png" 
          alt="BiteBuddy Premium Banquet Hall" 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'brightness(0.55)',
            zIndex: 0
          }}
        />
        <div style={{ position: 'relative', zIndex: 1, padding: '0 20px' }}>
          <h1 className="banquet-title">
            The Grand Banquet Hall
          </h1>
          <p className="banquet-subtitle">
            Host your wedding reception, milestone anniversary, or upscale corporate gala in our luxury grand event hall.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '30px', flexDirection: 'row', flexWrap: 'wrap' }}>
        
        {/* Left: Booking Details Form */}
        <div style={{ flex: '1 1 450px' }}>
          <div className="glass-panel" style={{ padding: '30px', marginBottom: '30px' }}>
            <h2 style={{ fontSize: '1.8rem', marginBottom: '15px', fontFamily: 'var(--font-display)', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Award size={28} style={{ color: 'var(--accent)' }} />
              <span>Banquet Booking Form</span>
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '20px' }}>
              Rent the Banquet Hall (capacity: 20–200 people) for gatherings, complete with luxury multi-course catering options.
            </p>

            <form onSubmit={handleBookingSubmit}>
              <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '20px' }}>
                {/* Date Selection */}
                <div className="form-group" style={{ flex: '1 1 200px', marginBottom: 0 }}>
                  <label className="form-label">Event Date</label>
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

                {/* Headcount */}
                <div className="form-group" style={{ flex: '1 1 200px', marginBottom: 0 }}>
                  <label className="form-label">Total Guests (20–200)</label>
                  <div style={{ position: 'relative' }}>
                    <Users size={18} style={{ 
                      position: 'absolute', 
                      left: '14px', 
                      top: '50%', 
                      transform: 'translateY(-50%)', 
                      color: 'var(--text-muted)' 
                    }} />
                    <input
                      type="number"
                      className="form-input"
                      style={{ paddingLeft: '44px' }}
                      required
                      min={20}
                      max={200}
                      value={partySize}
                      onChange={(e) => setPartySize(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {/* Event slot selection */}
              <div style={{ marginBottom: '25px' }}>
                <label className="form-label" style={{ marginBottom: '10px', display: 'block' }}>Choose Time Window (4 Hours)</label>
                
                {loadingSlots ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                    <div className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }}></div>
                    <span>Checking Banquet Hall vacancy...</span>
                  </div>
                ) : slotsError ? (
                  <div style={{ display: 'flex', gap: '8px', color: 'var(--danger)', fontSize: '0.85rem' }}>
                    <AlertCircle size={16} />
                    <span>{slotsError}</span>
                  </div>
                ) : slots.length === 0 ? (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No slots available. Try selecting another date.</p>
                ) : (
                  <div style={{ display: 'flex', gap: '15px' }}>
                    {slots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        disabled={!s.available}
                        onClick={() => setSelectedSlot(s.time)}
                        style={{
                          flex: 1,
                          padding: '15px 10px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid',
                          borderColor: !s.available 
                            ? 'transparent' 
                            : selectedSlot === s.time 
                              ? 'var(--primary)' 
                              : 'var(--border-glass)',
                          background: !s.available
                            ? 'rgba(0, 0, 0, 0.02)'
                            : selectedSlot === s.time
                              ? 'rgba(0, 77, 54, 0.08)'
                              : 'rgba(255, 255, 255, 0.5)',
                          color: !s.available
                            ? 'var(--text-muted)'
                            : selectedSlot === s.time
                              ? 'var(--primary)'
                              : 'var(--text-primary)',
                          cursor: s.available ? 'pointer' : 'not-allowed',
                          opacity: s.available ? 1 : 0.4,
                          transition: 'var(--transition-fast)',
                          textAlign: 'center'
                        }}
                      >
                        <div style={{ fontWeight: '700', fontSize: '0.95rem' }}>
                          {s.time === '11:30' ? 'Lunch Event' : 'Dinner Event'}
                        </div>
                        <div style={{ fontSize: '0.75rem', opacity: 0.8, marginTop: '4px' }}>
                          {s.time === '11:30' ? '11:30 AM - 3:30 PM' : '6:30 PM - 10:30 PM'}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--success)', marginTop: '4px', fontWeight: '500' }}>
                          {s.available ? 'Available' : 'Booked Out'}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Event Occasion */}
              <div className="form-group" style={{ marginBottom: '20px' }}>
                <label className="form-label">Occasion Category</label>
                <select 
                  className="form-input"
                  value={occasion} 
                  onChange={(e) => setOccasion(e.target.value)}
                >
                  <option value="wedding">Wedding Reception</option>
                  <option value="birthday">Birthday Celebration</option>
                  <option value="corporate">Corporate Gala / Seminar</option>
                  <option value="reunion">Family Reunion</option>
                  <option value="gathering">Large Social Gathering</option>
                </select>
              </div>

              {/* Special Requests */}
              <div className="form-group" style={{ marginBottom: '35px' }}>
                <label className="form-label">Custom Stage, AV, or Seating Requirements</label>
                <textarea
                  className="form-input"
                  style={{ minHeight: '80px', resize: 'vertical' }}
                  placeholder="Need dual microphones, projectors, specific stage lighting, round table configurations, etc."
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                ></textarea>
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

              {/* CTA */}
              {!isAuthenticated ? (
                <div style={{ textAlign: 'center' }}>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '15px' }}>
                    Please log in to finalize your banquet event request.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/login', { state: { from: { pathname: '/banquet' } } })}
                    className="btn btn-accent"
                    style={{ width: '100%', padding: '14px 0' }}
                  >
                    <LogIn size={16} />
                    <span>Log In to Request Banquet</span>
                  </button>
                </div>
              ) : (
                <button
                  type="submit"
                  className="btn btn-accent"
                  style={{ width: '100%', padding: '14px 0' }}
                  disabled={bookingLoading || loadingSlots || !selectedSlot}
                >
                  {bookingLoading ? (
                    <div className="spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
                  ) : (
                    <span>Request Banquet Hall Booking</span>
                  )}
                </button>
              )}
            </form>
          </div>
        </div>

        {/* Right: Catering Menu Selector & Quote Estimate */}
        <div style={{ flex: '1 1 350px' }}>
          <div className="glass-panel" style={{ padding: '30px', position: 'sticky', top: '100px' }}>
            <h3 style={{ fontSize: '1.4rem', borderBottom: '1px solid var(--border-glass)', paddingBottom: '15px', marginBottom: '20px', fontFamily: 'var(--font-display)' }}>
              Catering Customization
            </h3>

            {/* Quote Summary */}
            <div style={{ 
              background: 'linear-gradient(135deg, rgba(0, 77, 54, 0.05), rgba(197, 168, 128, 0.08))', 
              border: '1px solid var(--border-glass)',
              padding: '20px', 
              borderRadius: 'var(--radius-md)', 
              marginBottom: '25px',
              textAlign: 'center'
            }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Estimated Package Total</span>
              <h2 style={{ fontSize: '2.5rem', color: 'var(--accent)', margin: '8px 0', fontFamily: 'var(--font-display)' }}>
                ₹{estimatedTotalCost.toLocaleString()}
              </h2>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                {partySize} Guests &times; ₹{selectedMenu.price}/head
              </div>
            </div>

            {/* Menu Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {CATERING_MENUS.map((menu) => (
                <div 
                  key={menu.id}
                  onClick={() => setSelectedMenuId(menu.id)}
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid',
                    borderColor: selectedMenuId === menu.id ? 'var(--accent)' : 'var(--border-glass)',
                    background: selectedMenuId === menu.id ? 'rgba(138, 75, 255, 0.03)' : 'rgba(255, 255, 255, 0.01)',
                    cursor: 'pointer',
                    transition: 'var(--transition-fast)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontWeight: '700', fontSize: '1rem', color: selectedMenuId === menu.id ? 'var(--accent)' : 'var(--text-primary)' }}>
                      {menu.name}
                    </span>
                    <span style={{ fontWeight: '800', color: 'var(--accent)', fontSize: '1.05rem' }}>
                      ₹{menu.price}/head
                    </span>
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '12px', lineHeight: '1.4' }}>
                    {menu.description}
                  </p>
                  
                  {selectedMenuId === menu.id && (
                    <div style={{ borderTop: '1px solid rgba(138,75,255,0.1)', paddingTop: '10px', marginTop: '10px' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--accent)', marginBottom: '6px' }}>Package Perks:</div>
                      {menu.highlights.map((h, i) => (
                        <div key={i} style={{ display: 'flex', gap: '6px', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          <Check size={12} style={{ color: 'var(--success)', marginTop: '2px', flexShrink: 0 }} />
                          <span>{h}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
