import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { sessionAPI } from '../lib/api';
import { useSessionStore } from '../store/sessionStore';
import { 
  ArrowLeft, Receipt, CreditCard, Smartphone, Banknote, ShieldCheck, Check 
} from 'lucide-react';

export default function DineInPaymentPage() {
  const navigate = useNavigate();
  const { sessionCode } = useParams<{ sessionCode: string }>();
  const { diningMode } = useSessionStore();
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card' | 'upi'>('cash');

  useEffect(() => {
    const loadSessionOrders = async () => {
      try {
        const response = await sessionAPI.getSession(sessionCode || '');
        setSession(response.data);
      } catch (err) {
        console.error('Error loading session:', err);
        alert('Failed to load session orders');
      } finally {
        setLoading(false);
      }
    };

    loadSessionOrders();
  }, [sessionCode]);

  // Calculate totals from all session orders
  const allOrders = session?.orders || [];
  
  // Calculate original subtotal from items before discount
  const originalSubtotal = allOrders.reduce((sum: number, order: any) => sum + Number(order.subtotal_amount || order.total_amount || 0), 0);
  
  // Calculate total discount applied
  const discountAmount = allOrders.reduce((sum: number, order: any) => {
    const orig = Number(order.subtotal_amount || order.total_amount || 0);
    const pct = Number(order.discount_percent || 0);
    return sum + (orig * pct / 100);
  }, 0);

  const subtotal = originalSubtotal - discountAmount; // Discounted subtotal
  const tax = subtotal * 0.05; // 5% tax
  const grandTotal = subtotal + tax;

  // Get all items from all orders
  const allItems = allOrders.flatMap((order: any) => 
    (order.items || []).map((item: any) => ({
      ...item,
      member_name: session?.members?.find((m: any) => m.member_id === order.member_id)?.member_name || 'Guest'
    }))
  );

  const handlePayNow = async () => {
    if (!window.confirm(`Confirm payment of ₹${grandTotal.toFixed(2)}?`)) {
      return;
    }

    setPaying(true);
    
    try {
      // Simulate payment processing
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Complete the session on the backend
      await sessionAPI.completeSession(sessionCode || '');
      
      alert('✅ Payment successful! Thank you for dining with us.');
      
      // Redirect to reviews page to capture tableside guest experience before session clear
      navigate(`/session/${sessionCode}/review`);
    } catch (err) {
      console.error('Error completing payment:', err);
      alert('Failed to complete payment. Please try again or contact staff.');
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#004D36] border-t-transparent"></div>
        <p className="font-outfit font-bold text-[#004D36] text-xs uppercase tracking-wider animate-pulse">
          Generating Final Bill...
        </p>
      </div>
    );
  }

  if (!session || allOrders.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
        <div className="bg-white border border-gray-200 rounded-[32px] p-8 max-w-md text-center space-y-5 shadow-premium">
          <span className="text-5xl">📋</span>
          <p className="text-gray-500 font-lora">No active tableside orders found for this session.</p>
          <button
            onClick={() => navigate(`/session/${sessionCode}`)}
            className="w-full py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-12">
      
      {/* Sticky Premium Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 py-4.5 shadow-premium flex items-center justify-between">
        <button
          onClick={() => navigate(`/session/${sessionCode}`)}
          className="flex items-center gap-1.5 text-[#004D36] font-outfit font-bold text-xs bg-[#004D36]/5 hover:bg-[#004D36]/10 px-3 py-2 rounded-xl transition-all btn-bouncy"
        >
          <ArrowLeft className="w-4 h-4" />
          Dashboard
        </button>
        <div className="text-center">
          <h1 className="font-outfit font-black text-base text-[#004D36] tracking-tight flex items-center justify-center gap-1.5">
            <Receipt className="w-4.5 h-4.5 text-[#C5A880]" />
            Final Bill
          </h1>
          <p className="text-[10px] text-gray-400 font-lora uppercase tracking-wider">
            {diningMode === 'take_away' ? 'Takeaway Checkout' : 'Tableside Checkout'}
          </p>
        </div>
        <div className="w-20" />
      </header>

      <main className="max-w-4xl mx-auto px-4 mt-6 space-y-6">
        
        {/* Session Meta Info */}
        <div className="bg-white border border-gray-200 rounded-[32px] p-5 shadow-premium flex justify-between items-center">
          <div>
            <h2 className="font-outfit font-black text-lg text-[#004D36]">
              {diningMode === 'take_away' ? 'Takeaway Order' : `Table ${session.table_number}`}
            </h2>
            <p className="text-[9px] text-gray-400 font-mono tracking-tight">Code: {sessionCode}</p>
          </div>
          <div className="text-right">
            <span className="text-gray-400 text-[8px] uppercase tracking-wider block">Total Sub-Orders</span>
            <span className="font-outfit font-black text-xl text-[#004D36]">{allOrders.length}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Order Summary Checklist */}
          <div className="bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium space-y-5">
            <h3 className="font-outfit font-bold text-sm text-[#004D36] flex items-center gap-2 border-b border-gray-100 pb-3">
              🍱
              Order Line Items Summary
            </h3>
            
            <div className="space-y-3.5 max-h-[350px] overflow-y-auto pr-2 custom-scrollbar">
              {allItems.map((item: any, idx: number) => (
                <div key={idx} className="flex justify-between items-start py-2.5 border-b border-gray-100 last:border-b-0">
                  <div className="text-left space-y-0.5">
                    <p className="font-outfit font-bold text-xs text-gray-800">{item.item_name}</p>
                    <p className="text-[9px] text-gray-400 font-lora">
                      Qty: {item.quantity} • Ordered by: <span className="font-outfit font-bold text-[#004D36]">{item.member_name}</span>
                    </p>
                  </div>
                  <span className="font-outfit font-bold text-xs text-gray-700 ml-4">
                    ₹{Number(item.line_total).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            {/* Calculations board */}
            <div className="space-y-2.5 pt-4.5 border-t border-gray-100 text-xs">
              <div className="flex justify-between text-gray-500 font-lora">
                <span>Original Subtotal</span>
                <span>₹{originalSubtotal.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-red-600 font-bold font-lora animate-pulse">
                  <span>Comp Manager Discount</span>
                  <span>-₹{discountAmount.toFixed(2)}</span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-gray-700 font-semibold font-lora pt-1 border-t border-dashed border-gray-150">
                  <span>Discounted Subtotal</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-gray-500 font-lora">
                <span>GST (5%)</span>
                <span>₹{tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center text-base font-outfit font-black text-[#004D36] pt-3.5 border-t border-gray-150">
                <span>Grand Total</span>
                <span className="text-sm bg-[#004D36] text-white px-3 py-1 rounded-xl shadow-sm">
                  ₹{grandTotal.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Payment Method Selector Grid */}
          <div className="bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium space-y-6 flex flex-col justify-between">
            <div className="space-y-5">
              <h3 className="font-outfit font-bold text-sm text-[#004D36] flex items-center gap-2 border-b border-gray-100 pb-3">
                💳
                Select Payment Mode
              </h3>
              
              <div className="space-y-3">
                {[
                  { id: 'cash', label: 'Cash / Handover', desc: 'Pay at front register counters', icon: <Banknote className="w-5 h-5" /> },
                  { id: 'card', label: 'Credit / Debit Card', desc: 'Accept standard Visa/Mastercard', icon: <CreditCard className="w-5 h-5" /> },
                  { id: 'upi', label: 'Instant UPI QR', desc: 'Google Pay, PhonePe, or PayTM', icon: <Smartphone className="w-5 h-5" /> },
                ].map((method) => {
                  const isSelected = paymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      onClick={() => setPaymentMethod(method.id as 'cash' | 'card' | 'upi')}
                      className={`w-full p-4 rounded-2xl border transition-all text-left flex items-center gap-3.5 ${
                        isSelected
                          ? 'border-[#004D36] bg-[#004D36]/5 shadow-sm'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className={`p-2.5 rounded-xl ${isSelected ? 'bg-[#004D36] text-white' : 'bg-gray-100 text-gray-500'}`}>
                        {method.icon}
                      </div>
                      <div className="flex-1 text-left space-y-0.5">
                        <p className="font-outfit font-bold text-xs text-[#004D36]">{method.label}</p>
                        <p className="text-[9px] text-gray-400 font-lora">{method.desc}</p>
                      </div>
                      {isSelected && (
                        <div className="w-5 h-5 bg-[#004D36] rounded-full flex items-center justify-center text-white">
                          <Check className="w-3 h-3" strokeWidth={3} />
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CTA action */}
            <div className="space-y-4 pt-4 border-t border-gray-100">
              <button
                onClick={handlePayNow}
                disabled={paying}
                className="w-full bg-[#004D36] text-white py-4.5 rounded-2xl font-outfit font-bold text-xs uppercase tracking-wider shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-2 btn-bouncy disabled:opacity-50"
              >
                {paying ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                    {diningMode === 'take_away' ? 'Processing Takeaway Payment...' : 'Processing Tableside Payment...'}
                  </span>
                ) : (
                  <>
                    <ShieldCheck className="w-4.5 h-4.5 text-[#C5A880]" />
                    Complete Bill Payment • ₹{grandTotal.toFixed(2)}
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[8px] text-gray-400 font-lora">
                <span>🔒 Simulated safe encryption. No actual funds are charged.</span>
              </div>
            </div>
          </div>

        </div>

      </main>

    </div>
  );
}
