import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { orderAPI, reservationAPI, reviewAPI, complaintAPI } from '../lib/api';
import { 
  ShoppingBag, 
  Calendar, 
  Award, 
  AlertCircle, 
  Clock, 
  FileText, 
  Star, 
  HelpCircle,
  XCircle,
  Truck,
  CheckCircle,
  Activity
} from 'lucide-react';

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

interface Order {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  payment_status: string;
  total_amount: number;
  ordered_at: string;
  items?: {
    id: string;
    item_name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    chef_note?: string;
  }[];
}

interface Reservation {
  id: string;
  reservation_number: string;
  party_size: number;
  booking_type: string;
  booked_for: string;
  expires_at: string;
  status: string;
  table_preference: string;
  special_occasion: string;
  special_requests?: string;
  online_preferences?: any;
}

export default function DashboardPage() {
  const { isAuthenticated, user } = useAuthStore();
  const navigate = useNavigate();

  // Tab control: 'orders' | 'reservations' | 'banquets' | 'help'
  const [activeTab, setActiveTab] = useState<'orders' | 'reservations' | 'banquets' | 'help'>('orders');

  // API Data
  const [orders, setOrders] = useState<Order[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);

  // Review Modal State
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [overallStars, setOverallStars] = useState(5);
  const [foodStars, setFoodStars] = useState(5);
  const [serviceStars, setServiceStars] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Complaint Form State
  const [complaintType, setComplaintType] = useState('delivery_delay');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [submittingComplaint, setSubmittingComplaint] = useState(false);
  const [complaintSuccess, setComplaintSuccess] = useState(false);
  const [complaintOrderId, setComplaintOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    loadDashboardData();
  }, [isAuthenticated]);

  useEffect(() => {
    if (complaintSuccess) {
      const timer = setTimeout(() => {
        setComplaintSuccess(false);
        navigate('/');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [complaintSuccess, navigate]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [ordersRes, resRes] = await Promise.all([
        orderAPI.getOrders({ limit: 50 }),
        reservationAPI.getReservations(),
      ]);

      const fetchedOrders = ordersRes.data.data || [];
      const fetchedReservations = resRes.data.data || [];

      // Filter: only show delivery/pickup in online portal order dashboard
      setOrders(fetchedOrders.filter((o: any) => o.order_type === 'delivery' || o.order_type === 'pickup'));
      setReservations(fetchedReservations);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Cancel Reservation
  const handleCancelBooking = async (id: string) => {
    if (!window.confirm('Are you sure you want to cancel this reservation?')) return;
    try {
      await reservationAPI.cancelReservation(id, 'Cancelled by customer via online portal.');
      alert('Reservation cancelled successfully.');
      loadDashboardData();
    } catch (err) {
      console.error(err);
      alert('Failed to cancel reservation. Please call the restaurant.');
    }
  };

  // Submit Review
  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrderId) return;
    
    setSubmittingReview(true);
    try {
      await reviewAPI.submitReview({
        order_id: reviewOrderId,
        overall_stars: overallStars,
        food_stars: foodStars,
        service_stars: serviceStars,
        comment: reviewComment,
      });
      alert('Thank you! Your review has been submitted.');
      setReviewOrderId(null);
      setReviewComment('');
    } catch (err) {
      console.error(err);
      alert('Failed to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  // Submit Complaint
  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintSubject || !complaintDescription) {
      alert('Please fill out the subject and description.');
      return;
    }

    setSubmittingComplaint(true);
    try {
      await complaintAPI.createComplaint({
        complaint_type: complaintType,
        subject: complaintSubject,
        description: complaintDescription,
        order_id: complaintOrderId || undefined,
      });
      setComplaintSuccess(true);
      setComplaintSubject('');
      setComplaintDescription('');
      setComplaintOrderId(null);
    } catch (err) {
      console.error(err);
      alert('Failed to submit complaint.');
    } finally {
      setSubmittingComplaint(false);
    }
  };

  const deliveryOrders = orders;
  const standardReservations = reservations.filter((r) => r.booking_type !== 'banquet');
  const banquetReservations = reservations.filter((r) => r.booking_type === 'banquet');

  const getOrderStatusLabel = (status: string) => {
    switch (status) {
      case 'received': return { text: 'Received', color: 'badge-pending' };
      case 'preparing': return { text: 'In Kitchen', color: 'badge-pending' };
      case 'ready': return { text: 'Out for Delivery', color: 'badge-success' };
      case 'delivered': return { text: 'Delivered', color: 'badge-success' };
      case 'served': return { text: 'Completed', color: 'badge-success' };
      case 'cancelled': return { text: 'Cancelled', color: 'badge-pending' };
      default: return { text: status, color: 'badge-pending' };
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: '30px', flexDirection: 'row', flexWrap: 'wrap', marginBottom: '40px' }}>
        {/* Welcome Left Profile Header */}
        <div className="glass-panel" style={{ flex: '1 1 100%', padding: '30px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '20px' }}>
          <div>
            <h1 style={{ fontSize: '2.2rem', fontFamily: 'var(--font-display)', marginBottom: '5px' }}>
              Welcome back, {user?.full_name || 'Valued Guest'}
            </h1>
            <p style={{ color: 'var(--text-secondary)' }}>
              Manage your online food delivery, standard tables, and banquet hall bookings.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '15px' }}>
            <span className="badge badge-success" style={{ padding: '8px 16px' }}>{user?.customer_tier || 'Standard'} Member</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ 
        display: 'flex', 
        gap: '15px', 
        borderBottom: '1px solid var(--border-glass)', 
        paddingBottom: '1px',
        marginBottom: '30px',
        overflowX: 'auto'
      }}>
        <button 
          onClick={() => setActiveTab('orders')}
          style={{
            padding: '12px 24px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'orders' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'orders' ? 'var(--primary)' : 'var(--text-secondary)',
            fontFamily: 'var(--font-display)',
            fontWeight: '600',
            cursor: 'pointer',
            fontSize: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap'
          }}
        >
          <ShoppingBag size={18} />
          <span>Food Orders</span>
        </button>

        <button 
          onClick={() => setActiveTab('reservations')}
          style={{
            padding: '12px 24px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'reservations' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'reservations' ? 'var(--primary)' : 'var(--text-secondary)',
            fontFamily: 'var(--font-display)',
            fontWeight: '600',
            cursor: 'pointer',
            fontSize: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap'
          }}
        >
          <Calendar size={18} />
          <span>Table Bookings</span>
        </button>

        <button 
          onClick={() => setActiveTab('banquets')}
          style={{
            padding: '12px 24px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'banquets' ? '3px solid var(--accent)' : '3px solid transparent',
            color: activeTab === 'banquets' ? 'var(--accent)' : 'var(--text-secondary)',
            fontFamily: 'var(--font-display)',
            fontWeight: '600',
            cursor: 'pointer',
            fontSize: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap'
          }}
        >
          <Award size={18} />
          <span>Banquet Events</span>
        </button>

        <button 
          onClick={() => setActiveTab('help')}
          style={{
            padding: '12px 24px',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'help' ? '3px solid var(--primary)' : '3px solid transparent',
            color: activeTab === 'help' ? 'var(--primary)' : 'var(--text-secondary)',
            fontFamily: 'var(--font-display)',
            fontWeight: '600',
            cursor: 'pointer',
            fontSize: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            whiteSpace: 'nowrap'
          }}
        >
          <HelpCircle size={18} />
          <span>Customer Support</span>
        </button>
      </div>

      {/* Tab Panels */}
      {loading ? (
        <div className="flex-center" style={{ padding: '60px' }}>
          <div className="spinner"></div>
        </div>
      ) : (
        <div className="animate-fade-in">
          
          {/* TAB 1: DELIVERY ORDERS */}
          {activeTab === 'orders' && (
            <div>
              {deliveryOrders.length === 0 ? (
                <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  You have not placed any online delivery orders yet.
                </div>
              ) : (
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', 
                  gap: '24px' 
                }}>
                  {deliveryOrders.map((order) => {
                    const statusInfo = getOrderStatusLabel(order.status);
                    return (
                      <div 
                        key={order.id} 
                        className="glass-card animate-fade-in" 
                        style={{ 
                          padding: '24px', 
                          display: 'flex', 
                          flexDirection: 'column', 
                          justifyContent: 'space-between',
                          minHeight: '380px',
                          transition: 'var(--transition-normal)'
                        }}
                      >
                        {/* Header: Order Info and Status */}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                            <span style={{ fontWeight: '700', fontSize: '1.05rem', color: 'var(--text-primary)', letterSpacing: '0.5px' }}>
                              {order.order_number}
                            </span>
                            <span className={`badge ${statusInfo.color}`} style={{ padding: '4px 10px', fontSize: '0.75rem', fontWeight: '600' }}>
                              {statusInfo.text}
                            </span>
                          </div>
                          
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                            <span>
                              {new Date(order.ordered_at).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} at {new Date(order.ordered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <span>•</span>
                            <span style={{ 
                              color: order.payment_status === 'paid' ? 'var(--success)' : 'var(--primary)',
                              fontWeight: '600',
                              fontSize: '0.7rem',
                              letterSpacing: '0.3px'
                            }}>
                              {order.payment_status.toUpperCase()}
                            </span>
                          </div>
                        </div>

                        {/* Divider */}
                        <div style={{ height: '1px', background: 'var(--border-glass)', margin: '14px 0 10px 0' }} />

                        {/* Body: Items List */}
                        <div style={{ flex: 1, margin: '10px 0', minHeight: '120px' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                            ORDERED ITEMS
                          </span>
                          <div style={{ 
                            display: 'flex', 
                            flexDirection: 'column', 
                            gap: '8px', 
                            maxHeight: '130px', 
                            overflowY: 'auto', 
                            paddingRight: '5px' 
                          }}>
                            {(order.items || []).map((item: any, idx: number) => (
                              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', alignItems: 'center' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>
                                  <strong style={{ color: 'var(--primary)', marginRight: '6px' }}>{item.quantity}x</strong>
                                  {item.item_name}
                                </span>
                                <span style={{ color: 'var(--text-primary)', fontWeight: '500' }}>
                                  ₹{Number(item.line_total || (item.unit_price * item.quantity)).toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Divider */}
                        <div style={{ height: '1px', background: 'var(--border-glass)', margin: '10px 0 14px 0' }} />

                        {/* Footer: Price and CTA */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Total Paid</span>
                            <strong style={{ fontSize: '1.3rem', color: 'var(--primary)', fontFamily: 'var(--font-display)', fontWeight: '800' }}>
                              ₹{Number(order.total_amount).toFixed(2)}
                            </strong>
                          </div>

                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <button 
                              onClick={() => {
                                setComplaintOrderId(order.id);
                                setComplaintType('wrong_items');
                                setComplaintSubject(`Issue with Order ${order.order_number}`);
                                setActiveTab('help');
                              }}
                              className="btn btn-secondary" 
                              style={{ display: 'flex', gap: '6px', padding: '8px 12px', fontSize: '0.8rem', alignItems: 'center', borderColor: 'var(--border-glass)' }}
                            >
                              <HelpCircle size={13} style={{ color: 'var(--text-secondary)' }} />
                              <span>Get Help</span>
                            </button>

                            {(order.status === 'served' || order.status === 'delivered') ? (
                              <button 
                                onClick={() => setReviewOrderId(order.id)}
                                className="btn btn-secondary" 
                                style={{ display: 'flex', gap: '6px', padding: '8px 12px', fontSize: '0.8rem', alignItems: 'center' }}
                              >
                                <Star size={13} style={{ color: '#f1c40f', fill: '#f1c40f' }} />
                                <span>Leave Review</span>
                              </button>
                            ) : (
                              <div style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '6px', 
                                fontSize: '0.8rem', 
                                color: 'var(--text-secondary)', 
                                background: 'rgba(255,107,53,0.05)', 
                                padding: '8px 12px', 
                                borderRadius: '6px', 
                                border: '1px solid rgba(255,107,53,0.1)' 
                              }}>
                                <Activity size={12} className="animate-pulse" style={{ color: 'var(--primary)' }} />
                                <span>Live Tracking...</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TABLE BOOKINGS */}
          {activeTab === 'reservations' && (
            <div>
              {standardReservations.length === 0 ? (
                <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No table reservations booked yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {standardReservations.map((res) => (
                    <div key={res.id} className="glass-card" style={{ padding: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                          <span style={{ fontWeight: '700', fontSize: '1.1rem' }}>{res.reservation_number}</span>
                          <span className={`badge ${res.status === 'confirmed' ? 'badge-success' : 'badge-pending'}`}>
                            {res.status}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                          Booked for: <strong>{new Date(res.booked_for).toLocaleString()}</strong> | Seating preference: {res.table_preference.toUpperCase()} | Occasion: {res.special_occasion.toUpperCase()}
                        </div>
                        {res.special_requests && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '5px', fontStyle: 'italic' }}>
                            Requests: "{res.special_requests}"
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '25px' }}>
                        <div style={{ textAlign: 'center', background: 'rgba(0, 77, 54, 0.03)', padding: '8px 16px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-glass)' }}>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>Guests</span>
                          <span style={{ fontWeight: '700', fontSize: '1.1rem' }}>{res.party_size}</span>
                        </div>

                        {res.status === 'confirmed' && (
                          <button 
                            onClick={() => handleCancelBooking(res.id)}
                            className="btn btn-secondary" 
                            style={{ padding: '10px 16px', fontSize: '0.85rem', color: 'var(--danger)', borderColor: 'rgba(231,76,60,0.2)' }}
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: BANQUET EVENTS */}
          {activeTab === 'banquets' && (
            <div>
              {banquetReservations.length === 0 ? (
                <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No Banquet Hall events requested or booked yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  {banquetReservations.map((res) => {
                    const onlinePrefs = res.online_preferences || {};
                    const menuSelected = CATERING_MENUS.find((m) => m.id === onlinePrefs.catering_menu_selected) || CATERING_MENUS[1];
                    const estCost = onlinePrefs.estimated_banquet_cost || (menuSelected.price * res.party_size);
                    
                    return (
                      <div key={res.id} className="glass-card" style={{ 
                        padding: '24px', 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center', 
                        flexWrap: 'wrap', 
                        gap: '20px',
                        borderLeft: '4px solid var(--accent)'
                      }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                            <span style={{ fontWeight: '700', fontSize: '1.1rem', color: 'var(--accent)' }}>{res.reservation_number}</span>
                            <span className={`badge ${res.status === 'confirmed' ? 'badge-success' : 'badge-pending'}`} style={{ 
                              background: res.status === 'confirmed' ? 'var(--success-glow)' : 'rgba(138,75,255,0.1)',
                              color: res.status === 'confirmed' ? 'var(--success)' : 'var(--accent)',
                              borderColor: res.status === 'confirmed' ? 'rgba(46,204,113,0.3)' : 'rgba(138,75,255,0.3)'
                            }}>
                              {res.status === 'confirmed' ? 'Booking Confirmed' : 'Reviewing Request'}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            Event Date: <strong>{new Date(res.booked_for).toLocaleDateString()}</strong> at {new Date(res.booked_for).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} | Catering: {menuSelected.name} | Occasion: {res.special_occasion.toUpperCase()}
                          </div>
                          {res.special_requests && (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '5px', fontStyle: 'italic' }}>
                              AV/Stage Requests: "{res.special_requests}"
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '30px' }}>
                          <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', display: 'block' }}>Estimated cost</span>
                            <strong style={{ fontSize: '1.25rem', color: 'var(--accent)', display: 'block' }}>
                              ₹{estCost.toLocaleString()}
                            </strong>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{res.party_size} Guests</span>
                          </div>

                          {res.status === 'pending' && (
                            <button 
                              onClick={() => handleCancelBooking(res.id)}
                              className="btn btn-secondary" 
                              style={{ padding: '10px 16px', fontSize: '0.85rem', color: 'var(--danger)', borderColor: 'rgba(231,76,60,0.2)' }}
                            >
                              Withdraw
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SUPPORT (COMPLAINTS) */}
          {activeTab === 'help' && (
            <div style={{ maxWidth: '600px', margin: '0 auto' }}>
              <div className="glass-panel" style={{ padding: '30px' }}>
                <h3 style={{ fontSize: '1.4rem', marginBottom: '10px', fontFamily: 'var(--font-display)' }}>Submit Feedback / Lodge Complaint</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '25px' }}>
                  Have an issue with your home delivery order or reservation? Submit a complaint to our guest support desk.
                </p>

                {complaintSuccess ? (
                  <div style={{ textAlign: 'center', padding: '20px 0' }}>
                    <div style={{ color: 'var(--success)', marginBottom: '15px' }}>
                      <CheckCircle size={48} style={{ margin: '0 auto' }} />
                    </div>
                    <h4 style={{ fontSize: '1.2rem', marginBottom: '12px' }}>Complaint Successfully Filed</h4>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '20px', maxWidth: '480px', margin: '0 auto 20px auto' }}>
                      Thank you for contacting customer support! We sincerely appreciate you sharing this with us. Your satisfaction is our absolute priority, and our team is already working to make things right. We will contact you shortly with an update.
                    </p>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '25px' }}>
                      You will be redirected back to our homepage in a few seconds...
                    </p>
                    <button 
                      onClick={() => {
                        setComplaintSuccess(false);
                        navigate('/');
                      }} 
                      className="btn btn-primary"
                      style={{ padding: '10px 24px' }}
                    >
                      Go to Homepage Now
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleComplaintSubmit}>
                    {complaintOrderId && (
                      <div className="form-group" style={{ 
                        background: 'rgba(255,107,53,0.1)', 
                        padding: '10px 15px', 
                        borderRadius: '6px', 
                        border: '1px solid rgba(255,107,53,0.2)',
                        marginBottom: '20px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}>
                        <span style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: '600' }}>
                          Linked Order: {orders.find(o => o.id === complaintOrderId)?.order_number || 'Loading...'}
                        </span>
                        <button 
                          type="button" 
                          onClick={() => setComplaintOrderId(null)} 
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            fontSize: '0.8rem',
                            textDecoration: 'underline'
                          }}
                        >
                          Clear Link
                        </button>
                      </div>
                    )}

                    <div className="form-group">
                      <label className="form-label">Issue Category</label>
                      <select 
                        className="form-input"
                        value={complaintType}
                        onChange={(e) => setComplaintType(e.target.value)}
                      >
                        <option value="delivery_delay">Delivery Delay</option>
                        <option value="wrong_items">Incorrect / Missing Food Items</option>
                        <option value="food_quality">Food Quality Issues</option>
                        <option value="reservation_dispute">Table / Booking Dispute</option>
                        <option value="other">Other Incident</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Subject Title</label>
                      <input 
                        type="text" 
                        placeholder="Brief summary of the issue"
                        className="form-input"
                        required
                        value={complaintSubject}
                        onChange={(e) => setComplaintSubject(e.target.value)}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: '25px' }}>
                      <label className="form-label">Detailed Description</label>
                      <textarea 
                        placeholder="Provide details like order number, time, and specific details of what happened..."
                        className="form-input"
                        required
                        style={{ minHeight: '120px', resize: 'vertical' }}
                        value={complaintDescription}
                        onChange={(e) => setComplaintDescription(e.target.value)}
                      ></textarea>
                    </div>

                    <button 
                      type="submit" 
                      className="btn btn-primary" 
                      style={{ width: '100%', padding: '12px' }}
                      disabled={submittingComplaint}
                    >
                      {submittingComplaint ? (
                        <div className="spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
                      ) : (
                        <span>Submit Support Ticket</span>
                      )}
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

        </div>
      )}

      {/* REVIEW SUBMIT MODAL */}
      {reviewOrderId && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 200,
          padding: '20px'
        }}>
          <div className="glass-panel animate-fade-in" style={{ padding: '30px', maxWidth: '500px', width: '100%', position: 'relative' }}>
            <button 
              onClick={() => setReviewOrderId(null)}
              style={{
                position: 'absolute',
                top: '15px',
                right: '15px',
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                fontSize: '1.2rem'
              }}
            >
              <XCircle size={22} />
            </button>

            <h3 style={{ fontSize: '1.4rem', marginBottom: '15px', fontFamily: 'var(--font-display)', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Star size={20} style={{ color: '#f1c40f', fill: '#f1c40f' }} />
              <span>Submit Meal Review</span>
            </h3>
            
            <form onSubmit={handleReviewSubmit}>
              
              {/* Star rating grids */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Overall Experience:</span>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    {[1,2,3,4,5].map((star) => (
                      <Star 
                        key={star} 
                        size={20} 
                        onClick={() => setOverallStars(star)}
                        style={{ 
                          cursor: 'pointer',
                          color: star <= overallStars ? '#f1c40f' : 'var(--text-muted)',
                          fill: star <= overallStars ? '#f1c40f' : 'none'
                        }} 
                      />
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Food Quality:</span>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    {[1,2,3,4,5].map((star) => (
                      <Star 
                        key={star} 
                        size={20} 
                        onClick={() => setFoodStars(star)}
                        style={{ 
                          cursor: 'pointer',
                          color: star <= foodStars ? '#f1c40f' : 'var(--text-muted)',
                          fill: star <= foodStars ? '#f1c40f' : 'none'
                        }} 
                      />
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Service Speed:</span>
                  <div style={{ display: 'flex', gap: '5px' }}>
                    {[1,2,3,4,5].map((star) => (
                      <Star 
                        key={star} 
                        size={20} 
                        onClick={() => setServiceStars(star)}
                        style={{ 
                          cursor: 'pointer',
                          color: star <= serviceStars ? '#f1c40f' : 'var(--text-muted)',
                          fill: star <= serviceStars ? '#f1c40f' : 'none'
                        }} 
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '25px' }}>
                <label className="form-label">Review Comment (Optional)</label>
                <textarea 
                  placeholder="Share details of your experience (e.g. food taste, packaging quality, driver service)..."
                  className="form-input"
                  style={{ minHeight: '80px', resize: 'vertical' }}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                ></textarea>
              </div>

              <div style={{ display: 'flex', gap: '15px' }}>
                <button 
                  type="button" 
                  onClick={() => setReviewOrderId(null)} 
                  className="btn btn-secondary" 
                  style={{ flex: 1 }}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary" 
                  style={{ flex: 1 }}
                  disabled={submittingReview}
                >
                  {submittingReview ? (
                    <div className="spinner" style={{ width: '18px', height: '18px', borderWidth: '2px' }}></div>
                  ) : (
                    <span>Submit Review</span>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </div>
  );
}
