import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { sessionAPI, api } from '../lib/api';
import { useSessionStore } from '../store/sessionStore';
import { 
  Users, Check, CreditCard, Utensils, QrCode, Share2, Award, ShoppingBag, Minus, Plus, Bell
} from 'lucide-react';
import GetHelpModal from '../components/GetHelpModal';

export default function SessionDashboardPage() {
  const { sessionCode } = useParams<{ sessionCode: string }>();
  const navigate = useNavigate();
  const { sessionId, memberId, isHost, diningMode, members, setMembers, cart, updateCartQuantity, clearCart } = useSessionStore();
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [selectedHelpOrder, setSelectedHelpOrder] = useState<any | null>(null);


  const handlePlaceTakeawayOrder = async () => {
    if (cart.length === 0) return;
    setSubmittingOrder(true);
    try {
      const orderData = {
        session_id: sessionId,
        member_id: memberId,
        order_type: 'takeaway',
        channel: 'takeaway',
        is_session_order: true,
        items: cart.map((item) => ({
          menu_item_id: item.menu_item_id,
          item_name: item.name,
          quantity: item.quantity,
          unit_price: item.price,
          notes: item.customization ? JSON.stringify({
            spice_level: item.customization.spice_level,
            add_ons: item.customization.add_ons,
            portion_size: item.customization.portion_size,
            chef_note: item.customization.chef_note,
            allergens_note: item.customization.allergens_note
          }) : undefined
        })),
      };
      
      await api.post('/orders', orderData);
      clearCart();
      alert('Your takeaway order has been successfully placed! 🥡');
      // Force reload session to get the new order immediately
      const response = await sessionAPI.getSession(sessionCode!);
      setSession(response.data);
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.error || 'Failed to place takeaway order. Please try again.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const [qrCode, setQrCode] = useState('');
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [shareOrigin, setShareOrigin] = useState(window.location.origin);
  const [toasts, setToasts] = useState<any[]>([]);
  const [isOffline, setIsOffline] = useState(false);
  const [retryTrigger, setRetryTrigger] = useState(0);
  const [isRingingBell, setIsRingingBell] = useState(false);

  const handleRingBell = async () => {
    if (!sessionCode) return;
    setIsRingingBell(true);
    try {
      await sessionAPI.ringBell(sessionCode, memberId || undefined);
      triggerToast({
        id: `bell-${Date.now()}`,
        message: `🔔 Virtual bell rung! Waiter ${session?.assigned_waiter_name || 'staff'} has been notified.`,
        description: 'A waiter will be at your table shortly.',
        classes: 'bg-green-50 text-green-700 border border-green-200 font-bold',
        status: 'ready'
      });
    } catch (err: any) {
      console.error(err);
      alert(err.response?.data?.error || 'Failed to ring virtual bell. Please try again.');
    } finally {
      setIsRingingBell(false);
    }
  };

  const sessionRef = useRef<any>(null);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const triggerToast = (newToast: any) => {
    setToasts((prev) => [...prev, newToast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
    }, 5000);
  };

  useEffect(() => {
    if (!sessionCode) return;

    const loadSession = async () => {
      try {
        const response = await sessionAPI.getSession(sessionCode);
        const sessionData = response.data;
        setIsOffline(false);
        setError('');
        
        // Check if session is completed - redirect all members
        if (sessionData.status === 'completed') {
          alert('This session has been completed and payment has been processed. Thank you!');
          useSessionStore.getState().clearSession();
          navigate('/');
          return;
        }
        
        setSession((prevSession: any) => {
          if (prevSession && prevSession.orders && sessionData.orders) {
            sessionData.orders.forEach((newOrder: any) => {
              const oldOrder = prevSession.orders.find((o: any) => o.id === newOrder.id);
              if (oldOrder && oldOrder.status !== newOrder.status) {
                const statusDetails = getStatusDetails(newOrder.status);
                const itemNames = (newOrder.items || []).map((i: any) => `${i.quantity}x ${i.item_name}`).join(', ');
                triggerToast({
                  id: `${newOrder.id}-${newOrder.status}-${Date.now()}`,
                  message: `Order #${newOrder.order_number.slice(-6)} (${itemNames}) is now: ${statusDetails.label}!`,
                  description: statusDetails.timeLabel,
                  classes: statusDetails.classes,
                  status: newOrder.status
                });
              }
            });
          }
          return sessionData;
        });

        // Determine share origin (using LAN IP if on localhost)
        let baseOrigin = window.location.origin;
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
          try {
            const ipRes = await sessionAPI.getNetworkIp();
            if (ipRes.data && ipRes.data.ip && ipRes.data.ip !== 'localhost') {
              baseOrigin = `http://${ipRes.data.ip}:5173`;
            }
          } catch (ipErr) {
            console.error('Failed to get network IP:', ipErr);
          }
        }
        setShareOrigin(baseOrigin);

        // Generate QR code for joining
        const joinUrl = `${baseOrigin}/session/${sessionCode}/join`;
        const qr = await QRCode.toDataURL(joinUrl, {
          margin: 2,
          color: {
            dark: '#004d36', // Brand Forest Green QR
            light: '#faf8f5', // Brand Cream BG
          },
        });
        setQrCode(qr);
      } catch (err: any) {
        console.error(err);
        // Only trigger hard error page if session is not yet loaded (initial load)
        if (!sessionRef.current) {
          setError('Failed to fetch session details. Maybe it expired?');
        } else {
          setIsOffline(true);
        }
      } finally {
        setLoading(false);
      }
    };

    const loadMembers = async () => {
      try {
        const response = await sessionAPI.getSessionMembers(sessionCode);
        setMembers(response.data);
      } catch (err) {
        console.error('Error fetching members:', err);
      }
    };

    loadSession();
    loadMembers();

    // Set polling for session status and members every 3 seconds
    const interval = setInterval(() => {
      loadSession();
      loadMembers();
    }, 3000);
    return () => clearInterval(interval);
  }, [sessionCode, setMembers, navigate, retryTrigger]);

  const handleCopyLink = () => {
    const joinUrl = `${shareOrigin}/session/${sessionCode}/join`;
    navigator.clipboard.writeText(joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleEndSessionAndPay = () => {
    // Navigate to payment page to show all session orders and complete payment
    navigate(`/session/${sessionCode}/payment`);
  };

  const handleRetry = () => {
    setLoading(true);
    setError('');
    setIsOffline(false);
    setRetryTrigger((prev) => prev + 1);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#004D36] border-t-transparent"></div>
        <p className="font-outfit font-bold text-[#004D36] text-xs uppercase tracking-wider animate-pulse">
          Connecting Tableside...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-4">
        <div className="bg-white border border-gray-200 rounded-[32px] p-8 max-w-md text-center space-y-5 shadow-premium">
          <span className="text-5xl animate-bounce inline-block">⚠️</span>
          <h2 className="text-xl font-outfit font-black text-[#004D36]">{error}</h2>
          <p className="text-xs text-gray-500 font-lora">
            We couldn't load the session details. Please check your internet connection or try again.
          </p>
          <div className="flex flex-col gap-3">
            <button
              onClick={handleRetry}
              className="w-full py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              🔄 Retry Connecting
            </button>
            <button
              onClick={() => navigate('/')}
              className="w-full py-4 bg-white border border-gray-250 text-gray-700 font-outfit font-bold rounded-2xl hover:bg-gray-50 transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const getStatusDetails = (status: string) => {
    switch (status) {
      case 'received':
        return {
          label: 'Awaiting Kitchen',
          classes: 'bg-purple-50 text-purple-700 border border-purple-150 font-bold',
          timeLabel: 'Submitted to queue',
          estWait: 'Est. Wait: 15-20 mins'
        };
      case 'confirmed':
        return {
          label: 'Accepted',
          classes: 'bg-blue-50 text-blue-700 border border-blue-150 font-bold',
          timeLabel: 'Awaiting preparation start',
          estWait: 'Est. Wait: 10-15 mins'
        };
      case 'preparing':
        return {
          label: '🍳 Cooking in Kitchen',
          classes: 'bg-amber-50 text-amber-700 border border-amber-150 font-bold animate-pulse',
          timeLabel: 'Food is being prepared now',
          estWait: 'Est. Wait: 5-10 mins'
        };
      case 'ready':
        return {
          label: '🟢 Food Ready!',
          classes: 'bg-green-50 text-green-700 border border-green-200 font-black animate-bounce',
          timeLabel: 'Order is ready to serve',
          estWait: 'Ready to serve now!'
        };
      case 'served':
      case 'completed':
        return {
          label: 'Delivered',
          classes: 'bg-stone-50 text-stone-600 border border-stone-150 font-bold',
          timeLabel: 'Enjoy your meal!',
          estWait: 'Served'
        };
      default:
        return {
          label: status || 'Pending',
          classes: 'bg-gray-50 text-gray-600 border border-gray-200 font-bold',
          timeLabel: 'Order processing',
          estWait: 'Checking...'
        };
    }
  };

  const sessionTotal = session?.orders?.reduce((acc: number, o: any) => acc + Number(o.total_amount || 0), 0) || 0;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-12">
      {/* Reconnection Overlay/Banner */}
      {isOffline && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4 animate-slide-in pointer-events-auto">
          <div className="bg-white/95 border border-red-200 shadow-2xl rounded-2xl p-4 flex items-center justify-between gap-4 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
              </span>
              <div className="text-left">
                <p className="font-outfit font-bold text-xs text-[#004D36]">Connection Lost</p>
                <p className="font-lora text-[10px] text-gray-500">Attempting to reconnect...</p>
              </div>
            </div>
            <button
              onClick={handleRetry}
              className="px-3.5 py-1.5 bg-[#004D36] text-white hover:bg-[#0A6B4E] font-outfit font-bold rounded-xl text-[10px] transition-all flex items-center gap-1 active:scale-95 shadow-sm uppercase tracking-wider"
            >
              🔄 Retry
            </button>
          </div>
        </div>
      )}

      {/* Decorative Blur Blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#004D36]/5 rounded-full blur-[120px]" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#C5A880]/5 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-5xl mx-auto px-4 pt-6 space-y-6">        {/* Header Dashboard Block */}
        <header className="bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium flex flex-col md:flex-row justify-between items-start md:items-center gap-6 animate-fade-in">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#004D36]/10 text-[#004D36] font-outfit font-bold rounded-full text-[10px] uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-[#004D36] animate-ping" />
              {diningMode === 'take_away' ? 'Active Takeaway Session' : 'Active Dine-In Session'}
            </span>
            <div className="space-y-0.5">
              <h1 className="text-3xl font-outfit font-black tracking-tight text-[#004D36]">
                {diningMode === 'take_away' ? 'Takeaway Order' : `Table ${session?.table_number || '01'}`}
              </h1>
              <p className="text-xs text-gray-400 font-lora">
                Session Code:{' '}
                <span className="text-[#004D36] font-mono font-extrabold bg-[#004D36]/5 border border-[#004D36]/10 px-2 py-0.5 rounded text-xs">
                  {sessionCode}
                </span>
              </p>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex gap-3 w-full md:w-auto">
            <button
              onClick={handleRingBell}
              disabled={!session?.assigned_waiter_name || isRingingBell}
              className="flex-1 md:flex-none px-6 py-4 bg-rose-50 text-rose-600 border border-rose-200 font-outfit font-bold rounded-2xl hover:bg-rose-100 disabled:bg-gray-50 disabled:text-gray-400 transition-all flex items-center justify-center gap-1.5 text-xs uppercase shadow-sm btn-bouncy"
            >
              <Bell className={`w-4 h-4 ${isRingingBell ? 'animate-bounce' : ''}`} />
              {isRingingBell ? 'Calling...' : 'Call Staff'}
            </button>
            <button
              onClick={() => navigate(`/session/${sessionCode}/menu`)}
              className="flex-1 md:flex-none px-6 py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy text-xs uppercase"
            >
              <Utensils className="w-4 h-4" />
              Order Food
            </button>
            {isHost && (
              <button
                onClick={handleEndSessionAndPay}
                className="flex-grow md:flex-none px-6 py-4 bg-white border border-[#C5A880] text-[#C5A880] font-outfit font-bold rounded-2xl hover:bg-gray-50 transition-all flex items-center justify-center gap-1.5 text-xs uppercase shadow-sm"
              >
                <CreditCard className="w-4 h-4" />
                End & Pay
              </button>
            )}
          </div>
        </header>

        {/* Dashboard Grid */}
        {diningMode === 'take_away' ? (
          /* Custom Takeaway Layout */
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            
            {/* Takeaway Info and Checklist card (col-span-5) */}
            <div className="md:col-span-5 bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium space-y-6 flex flex-col justify-start animate-fade-in">
              <div className="space-y-1.5 pb-4 border-b border-gray-100">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#C5A880]/15 text-[#C5A880] font-outfit font-bold rounded-full text-[9px] uppercase tracking-wider">
                  Takeaway Summary
                </span>
                <h2 className="text-lg font-outfit font-bold text-[#004D36]">
                  Takeaway Session
                </h2>
                <p className="text-gray-400 text-[10px] font-lora leading-relaxed">
                  You have opted for takeaway. Browse our premium menu to place your orders, and track your kitchen cooking status live.
                </p>
              </div>

              {/* Steps Progress Checklist */}
              <div className="space-y-4">
                <h3 className="font-outfit font-bold text-xs text-[#004D36] uppercase tracking-wider">Order Steps</h3>
                
                <div className="space-y-3.5">
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-green-500 text-white flex items-center justify-center font-outfit text-xs font-bold shadow-sm">
                      ✓
                    </div>
                    <div>
                      <h4 className="font-outfit font-bold text-xs text-gray-800">1. Guest Info Linked</h4>
                      <p className="text-[9px] text-gray-400 font-lora">Your contact details are linked to session #{sessionCode}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center font-outfit text-xs font-bold shadow-sm ${
                      (session?.orders?.length || 0) > 0 ? 'bg-green-500 text-white' : 'bg-[#004D36] text-white animate-pulse'
                    }`}>
                      {(session?.orders?.length || 0) > 0 ? '✓' : '2'}
                    </div>
                    <div>
                      <h4 className="font-outfit font-bold text-xs text-gray-800">2. Select Gourmet Dishes</h4>
                      <p className="text-[9px] text-gray-400 font-lora">Browse menu, select customisations, and submit orders</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center font-outfit text-xs font-bold shadow-sm ${
                      session?.status === 'completed' ? 'bg-green-500 text-white' : 'bg-white border border-gray-200 text-gray-400'
                    }`}>
                      3
                    </div>
                    <div>
                      <h4 className="font-outfit font-bold text-xs text-gray-800">3. Checkout & Payment</h4>
                      <p className="text-[9px] text-gray-400 font-lora">Complete your payment. The host can finalize order items easily</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Running Total card */}
              {sessionTotal > 0 && (
                <div className="bg-[#004D36]/5 p-4.5 rounded-2xl border border-[#004D36]/15 flex justify-between items-center shadow-sm">
                  <div className="text-left leading-tight">
                    <span className="text-[9px] text-gray-400 font-lora block uppercase">Running Total</span>
                    <span className="text-[#004D36] font-outfit font-black text-lg">
                      ₹{sessionTotal.toFixed(2)}
                    </span>
                  </div>
                  <span className="bg-[#C5A880]/15 border border-[#C5A880]/30 text-[#C5A880] px-3 py-1 rounded-xl text-[10px] font-outfit font-bold uppercase tracking-wider">
                    {session?.orders?.length || 0} Order{(session?.orders?.length || 0) !== 1 ? 's' : ''} Placed
                  </span>
                </div>
              )}
            </div>

            {/* Right Column (col-span-7) */}
            <div className="md:col-span-7 flex flex-col gap-6">

              {/* Pending Cart Items Card */}
              {cart.length > 0 && (
                <div className="bg-white border-2 border-dashed border-[#C5A880]/60 rounded-[32px] p-6 shadow-premium space-y-4 text-left animate-fade-in">
                  {/* Cart Header */}
                  <div className="flex justify-between items-center pb-3 border-b border-gray-100">
                    <h3 className="font-outfit font-black text-sm text-[#004D36] uppercase tracking-wider flex items-center gap-1.5">
                      <span>🛒</span> Pending Cart Items
                    </h3>
                    <span className="bg-[#C5A880]/15 text-[#C5A880] border border-[#C5A880]/30 px-2.5 py-0.5 rounded-md text-[8px] font-outfit font-extrabold uppercase animate-pulse">
                      Not Placed Yet
                    </span>
                  </div>

                  {/* Items List */}
                  <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
                    {cart.map((item) => (
                      <div 
                        key={item.id} 
                        className="flex justify-between items-center gap-4 bg-[#FAF8F5]/85 border border-gray-250/60 rounded-2xl p-3.5 shadow-sm"
                      >
                        <div className="space-y-1 text-left flex-grow">
                          <h4 className="font-outfit font-bold text-xs text-gray-800 leading-tight">
                            {item.name}
                          </h4>
                          <p className="text-[10px] text-[#C5A880] font-semibold">
                            ₹{item.price.toFixed(2)}
                          </p>
                          {item.customization?.chef_note && (
                            <p className="text-[9px] text-orange-700 bg-orange-50 px-2 py-0.5 rounded border border-orange-100 inline-block mr-1">
                              📝 Note: "{item.customization.chef_note}"
                            </p>
                          )}
                          {item.customization?.allergens_note && (
                            <p className="text-[9px] text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-100 animate-pulse font-bold inline-block">
                              ⚠️ Allergy: {item.customization.allergens_note}
                            </p>
                          )}
                        </div>

                        {/* Controls */}
                        <div className="flex items-center bg-white border border-gray-200 rounded-xl p-1 gap-2 shadow-inner flex-shrink-0">
                          <button 
                            onClick={() => updateCartQuantity(item.id, -1)} 
                            className="w-5.5 h-5.5 bg-gray-50 border border-gray-150 rounded-md flex items-center justify-center text-gray-500 hover:bg-red-50 hover:text-red-600 transition-all font-bold active:scale-95"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-outfit font-black text-xs text-[#004D36] min-w-[12px] text-center">
                            {item.quantity}
                          </span>
                          <button 
                            onClick={() => updateCartQuantity(item.id, 1)} 
                            className="w-5.5 h-5.5 bg-gray-50 border border-gray-150 rounded-md flex items-center justify-center text-gray-500 hover:bg-green-50 hover:text-green-600 transition-all font-bold active:scale-95"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Total & Checkout CTA */}
                  <div className="pt-3 border-t border-gray-100 space-y-3">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-lora text-gray-400 font-semibold">Cart Total:</span>
                      <span className="font-outfit font-black text-sm text-[#004D36]">
                        ₹{cart.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2)}
                      </span>
                    </div>
                    <button
                      disabled={submittingOrder}
                      onClick={handlePlaceTakeawayOrder}
                      className="w-full py-3.5 bg-[#C5A880] hover:bg-[#B79A72] text-white font-outfit font-black rounded-2xl text-xs uppercase tracking-wider shadow-premium-gold transition-all btn-bouncy flex items-center justify-center gap-1.5 active:scale-[0.98]"
                    >
                      {submittingOrder ? (
                        <>
                          <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                          Placing Takeaway Order...
                        </>
                      ) : (
                        `🔥 Place Takeaway Order (₹${cart.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2)})`
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* Active Takeaway Orders list */}
              <div className="bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium flex flex-col justify-start animate-fade-in space-y-6">
                <div className="flex justify-between items-center pb-4 border-b border-gray-100">
                  <h2 className="text-lg font-outfit font-bold text-[#004D36] flex items-center gap-2">
                    <Utensils className="w-5 h-5 text-[#C5A880]" />
                    Active Takeaway Orders
                  </h2>
                </div>

                <div className="space-y-4 max-h-[420px] overflow-y-auto pr-2 custom-scrollbar">
                  {session?.orders && session.orders.length > 0 ? (
                    session.orders.map((order: any, oIdx: number) => {
                      const statusDetails = getStatusDetails(order.status);
                      return (
                        <div key={order.id || oIdx} className="bg-[#FAF8F5]/60 border border-gray-200 rounded-3xl p-4.5 shadow-sm space-y-3.5 animate-fade-in">
                          {/* Order Ticket Header & Status */}
                          <div className="flex justify-between items-center pb-2 border-b border-gray-200/60">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-outfit font-black text-[#004D36] text-xs">
                                Ticket #{order.order_number.slice(-6)}
                              </span>
                              {order.is_session_order && (
                                <span className="text-[8px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded border border-amber-150 font-bold uppercase tracking-wide">
                                  Add-on
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setSelectedHelpOrder(order)}
                                className="text-[9px] bg-orange-50 text-orange-600 px-2 py-0.5 rounded border border-orange-200 hover:bg-orange-100 font-bold uppercase tracking-wide transition active:scale-95"
                              >
                                Get Help
                              </button>
                            </div>
                            <span className={`px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${statusDetails.classes}`}>
                              {statusDetails.label}
                            </span>
                          </div>

                          {/* Items list */}
                          <div className="space-y-2 pt-1">
                            {(order.items || []).map((item: any, idx: number) => (
                              <div key={idx} className="flex justify-between items-center text-xs font-lora">
                                <span className="text-gray-600">
                                  <span className="text-[#004D36] font-outfit font-bold">{item.quantity}x</span> {item.item_name}
                                </span>
                                <span className="font-outfit font-semibold text-gray-500">₹{Number(item.line_total).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>

                          {/* Wait Time Indicator */}
                          <div className="pt-2 border-t border-gray-150 flex justify-between items-center text-[10px] font-outfit text-gray-400">
                            <span className="flex items-center gap-1.5 font-semibold">
                              <span>⏱️</span>
                              <span>{statusDetails.timeLabel}</span>
                            </span>
                            <span className="font-bold text-gray-600">{statusDetails.estWait}</span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    /* Gourmet Empty state for no orders yet */
                    <div className="py-12 text-center flex flex-col items-center justify-center space-y-4">
                      <div className="w-16 h-16 rounded-full bg-[#004D36]/5 flex items-center justify-center text-[#C5A880] border border-[#004D36]/10 animate-pulse">
                        <ShoppingBag className="w-7 h-7" />
                      </div>
                      <div className="space-y-1 max-w-xs">
                        <h3 className="font-outfit font-bold text-sm text-[#004D36]">No dishes selected yet</h3>
                        <p className="text-[10px] text-gray-400 font-lora leading-relaxed">
                          Tap the <strong>"Order Food"</strong> button above to browse our gourmet collection and start cooking!
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

            </div>

          </div>
        ) : (
          /* Standard Dine-In Layout */
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            
            {/* Left Column: QR Code & Assigned Waiter / Bell */}
            <div className="md:col-span-5 space-y-6 flex flex-col">
              {/* Share QR Polaroid Card */}
              <div className="bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium text-center space-y-6 flex flex-col justify-center items-center animate-fade-in">
                <div className="space-y-1">
                  <h2 className="text-lg font-outfit font-bold text-[#004D36] flex items-center justify-center gap-1.5">
                    <QrCode className="w-5 h-5 text-[#C5A880]" />
                    Share QR Code
                  </h2>
                  <p className="text-gray-400 text-[10px] font-lora">
                    Diners scan this frameset to join tableside group orders instantly.
                  </p>
                </div>

                {qrCode ? (
                  <div className="p-4 bg-[#FAF8F5] border border-gray-150 rounded-[24px] shadow-inner transition-transform duration-300 hover:rotate-1">
                    <img src={qrCode} alt="Join QR Code" className="w-40 h-40 mix-blend-multiply" />
                  </div>
                ) : (
                  <div className="w-40 h-40 bg-[#FAF8F5] border border-gray-200 rounded-[24px] animate-pulse" />
                )}

                <div className="w-full space-y-2">
                  <button
                    onClick={handleCopyLink}
                    className={`w-full py-3.5 px-6 rounded-2xl font-outfit font-bold transition-all text-xs flex items-center justify-center gap-2 ${
                      copied
                        ? 'bg-green-600 text-white shadow-sm'
                        : 'bg-[#FAF8F5] hover:bg-[#FAF8F5]/80 text-[#004D36] border border-gray-200'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4" />
                        Link Copied!
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4 text-[#C5A880]" />
                        Copy Join Link
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Assigned Waiter & Virtual Bell Card */}
              <div className="bg-white border border-gray-205 rounded-[32px] p-6 shadow-premium space-y-4 animate-fade-in text-left">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[#FAF8F5] border border-gray-150 rounded-xl flex items-center justify-center text-[#C5A880] text-lg shadow-inner">
                    🧑‍🍳
                  </div>
                  <div className="flex-1">
                    <span className="text-[9px] text-gray-400 font-lora block uppercase">Assigned Staff</span>
                    <h3 className="font-outfit font-black text-sm text-[#004D36]">
                      {session?.assigned_waiter_name || 'Assigning Staff...'}
                    </h3>
                  </div>
                </div>
                <p className="text-[10px] text-gray-500 font-lora leading-relaxed">
                  Need service or have a question? Ring the virtual bell to alert your table's waiter directly.
                </p>
                <button
                  onClick={handleRingBell}
                  disabled={!session?.assigned_waiter_name || isRingingBell}
                  className="w-full py-3.5 bg-rose-50 hover:bg-rose-100 disabled:bg-gray-100 disabled:text-gray-400 text-rose-600 font-outfit font-bold rounded-2xl transition-all flex items-center justify-center gap-1.5 text-xs uppercase shadow-sm btn-bouncy"
                >
                  <Bell className={`w-4 h-4 ${isRingingBell ? 'animate-bounce' : ''}`} />
                  {isRingingBell ? 'Ringing Bell...' : 'Ring Virtual Bell'}
                </button>
              </div>
            </div>

            {/* Members List Panel */}
            <div className="md:col-span-7 bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium flex flex-col justify-start animate-fade-in space-y-6">
              <div className="flex justify-between items-center pb-4 border-b border-gray-100">
                <h2 className="text-lg font-outfit font-bold text-[#004D36] flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#C5A880]" />
                  Group Diners ({members.length})
                </h2>
                {sessionTotal > 0 && (
                  <div className="bg-[#004D36]/5 px-4.5 py-2.5 rounded-2xl border border-[#004D36]/15 flex items-center gap-1.5 shadow-sm animate-pulse-slow">
                    <Award className="w-4 h-4 text-[#C5A880]" />
                    <div className="text-left leading-tight">
                      <span className="text-[8px] text-gray-400 font-lora block uppercase">Running Total</span>
                      <span className="text-[#004D36] font-outfit font-black text-sm">
                        ₹{sessionTotal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4 max-h-[350px] overflow-y-auto pr-2 custom-scrollbar">
                {members.map((member) => {
                  const memberOrders = session?.orders?.filter((o: any) => o.member_id === member.member_id) || [];
                  const memberTotal = memberOrders.reduce((sum: number, o: any) => sum + Number(o.total_amount || 0), 0);

                  return (
                    <div key={member.id} className="space-y-2">
                      <div className="flex items-center justify-between p-3 bg-[#FAF8F5] border border-gray-150 rounded-2xl hover:border-[#004D36]/20 transition-all shadow-sm">
                        <div className="flex items-center space-x-3.5">
                          <div className="w-10 h-10 bg-[#004D36] rounded-xl flex items-center justify-center text-white text-md font-outfit font-black shadow shadow-[#004D36]/10 uppercase">
                            {member.member_name?.[0] || 'G'}
                          </div>
                          <div className="text-left">
                            <p className="font-outfit font-bold text-xs text-[#004D36] flex items-center gap-1.5">
                              {member.member_name || 'Guest'}
                              {member.is_host && (
                                <span className="bg-[#C5A880]/15 border border-[#C5A880]/30 text-[#C5A880] px-2 py-0.5 rounded-full text-[8px] uppercase tracking-wide">
                                  Host
                                </span>
                              )}
                            </p>
                            <p className="text-[8px] text-gray-400 font-mono tracking-tight">{member.member_id}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {memberTotal > 0 && (
                            <span className="text-[10px] font-outfit font-bold text-gray-500 bg-white border border-gray-200 px-2.5 py-1 rounded-lg">
                              ₹{memberTotal.toFixed(2)}
                            </span>
                          )}
                          {member.member_id === memberId && (
                            <span className="bg-[#004D36] text-white px-2.5 py-1 rounded-lg text-[8px] font-outfit font-black uppercase tracking-wider">
                              You
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Member's individual orders list with live status tracking */}
                      {memberOrders.length > 0 && (
                        <div className="ml-13 space-y-3">
                          {memberOrders.map((order: any, oIdx: number) => {
                            const statusDetails = getStatusDetails(order.status);
                            return (
                              <div key={order.id || oIdx} className="bg-white border border-gray-200 rounded-[20px] p-3.5 shadow-sm space-y-2 animate-fade-in text-xs">
                                {/* Order Ticket Header & Status */}
                                <div className="flex justify-between items-center pb-2 border-b border-gray-100">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-outfit font-black text-[#004D36] text-[10px]">
                                      Ticket #{order.order_number.slice(-6)}
                                    </span>
                                    {order.is_session_order && (
                                      <span className="text-[8px] bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded border border-amber-150 font-bold uppercase tracking-wide">
                                        Add-on
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setSelectedHelpOrder(order)}
                                      className="text-[8px] bg-orange-50 text-orange-600 px-1.5 py-0.5 rounded border border-orange-200 hover:bg-orange-100 font-bold uppercase tracking-wide transition active:scale-95"
                                    >
                                      Get Help
                                    </button>
                                  </div>
                                  <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${statusDetails.classes}`}>
                                    {statusDetails.label}
                                  </span>
                                </div>

                                {/* Items list */}
                                <div className="space-y-1.5 pt-1">
                                  {(order.items || []).map((item: any, idx: number) => (
                                    <div key={idx} className="flex justify-between items-center text-[10px] font-lora">
                                      <span className="text-gray-500">
                                        <span className="text-[#004D36] font-outfit font-bold">{item.quantity}x</span> {item.item_name}
                                      </span>
                                      <span className="font-outfit font-semibold text-gray-400">₹{Number(item.line_total).toFixed(2)}</span>
                                    </div>
                                  ))}
                                </div>

                                {/* Wait Time Indicator */}
                                <div className="pt-2 border-t border-gray-100 flex justify-between items-center text-[9px] font-outfit text-gray-400">
                                  <span className="flex items-center gap-1 font-semibold">
                                    <span>⏱️</span>
                                    <span>{statusDetails.timeLabel}</span>
                                  </span>
                                  <span className="font-bold text-gray-500">{statusDetails.estWait}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        </div>
      <div className="fixed bottom-6 right-6 z-50 space-y-3 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="p-4.5 rounded-2xl border border-gray-150 shadow-2xl flex items-start gap-3.5 pointer-events-auto animate-slide-in backdrop-blur-md bg-white/95 transition-all duration-300 relative overflow-hidden"
          >
            {/* Status colored vertical bar */}
            <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${
              toast.status === 'received' ? 'bg-purple-500' :
              toast.status === 'confirmed' ? 'bg-blue-500' :
              toast.status === 'preparing' ? 'bg-amber-500' :
              toast.status === 'ready' ? 'bg-green-500' :
              'bg-stone-400'
            }`} />

            {/* Icon box */}
            <div className={`p-2 rounded-xl text-lg flex-shrink-0 border flex items-center justify-center ${
              toast.status === 'received' ? 'bg-purple-50 border-purple-100 text-purple-600' :
              toast.status === 'confirmed' ? 'bg-blue-50 border-blue-100 text-blue-600' :
              toast.status === 'preparing' ? 'bg-amber-50 border-amber-100 text-amber-600' :
              toast.status === 'ready' ? 'bg-green-50 border-green-100 text-green-600' :
              'bg-stone-50 border-stone-100 text-stone-600'
            }`}>
              {toast.status === 'preparing' ? '🍳' : toast.status === 'ready' ? '🟢' : toast.status === 'served' || toast.status === 'completed' ? '🍽️' : '📋'}
            </div>

            <div className="text-left space-y-1 pr-4">
              <p className="font-outfit font-black text-[9px] uppercase tracking-wider text-[#004D36] flex items-center gap-1.5">
                Order Status Update
                <span className={`w-1.5 h-1.5 rounded-full ${
                  toast.status === 'preparing' ? 'bg-amber-500 animate-pulse' :
                  toast.status === 'ready' ? 'bg-green-500 animate-ping' :
                  toast.status === 'received' ? 'bg-purple-500' :
                  toast.status === 'confirmed' ? 'bg-blue-500' :
                  'bg-stone-400'
                }`} />
              </p>
              <p className="font-lora text-[11px] text-gray-800 leading-normal font-bold">{toast.message}</p>
              <p className="font-outfit text-[9px] text-gray-400 font-semibold flex items-center gap-1">
                <span>⏱️</span>
                <span>{toast.description}</span>
              </p>
            </div>

            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-gray-400 hover:text-gray-600 transition absolute top-3.5 right-3.5 text-[10px] font-bold"
            >
              ✕
            </button>

            {/* Countdown progress bar */}
            <div 
              className="absolute bottom-0 left-0 right-0 h-1 transition-all ease-linear"
              style={{
                width: '100%',
                animation: 'shrink-width 5s linear forwards',
                backgroundColor: 
                  toast.status === 'received' ? '#a855f7' :
                  toast.status === 'confirmed' ? '#3b82f6' :
                  toast.status === 'preparing' ? '#f59e0b' :
                  toast.status === 'ready' ? '#22c55e' :
                  '#a8a29e'
              }}
            />
          </div>
        ))}
      </div>
      {/* Get Help Modals */}
      {selectedHelpOrder && (
        <GetHelpModal
          isOpen={!!selectedHelpOrder}
          onClose={() => setSelectedHelpOrder(null)}
          orderId={selectedHelpOrder.id}
          orderNumber={selectedHelpOrder.order_number}
          sessionCode={sessionCode}
        />
      )}


    </div>
  );
}
