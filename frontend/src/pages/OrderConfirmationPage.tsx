import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, Check, Bell, Shield, 
  Smile, ChevronRight, Star
} from 'lucide-react';

export default function OrderConfirmationPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as any;
  // const { sessionCode } = useSessionStore();

  // Emulate stages of order progress for Slide 6 mockups:
  // 0: Order Confirmed (Pane 13)
  // 1: Live Order Tracking (Pane 14)
  // 2: Order Ready & Feedback (Pane 15)
  const [pipelineState, setPipelineState] = useState<0 | 1 | 2>(0);
  const [orderProgress, setOrderProgress] = useState(35);
  const [timeLeft, setTimeLeft] = useState(20); // 20 minutes

  // Review state
  const [rating, setRating] = useState(0);
  const [ratingHover, setRatingHover] = useState(0);

  useEffect(() => {
    // Automatically increment progress slowly in State 1
    if (pipelineState === 1) {
      const interval = setInterval(() => {
        setOrderProgress((p) => {
          if (p >= 95) {
            setPipelineState(2); // Go to state 2 (Ready!)
            clearInterval(interval);
            return 100;
          }
          return p + 5;
        });
        setTimeLeft((t) => Math.max(1, t - 1));
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [pipelineState]);

  const orderNumber = state?.orderNumber || 'BB24T05-1256';
  const total = state?.total || 554.30;
  const orderType = state?.orderType || 'dine_in';
  console.log('Order Details:', orderType, total);
  
  // Custom items list mock
  const orderItems = [
    { name: 'Paneer Butter Masala', desc: 'Regular • Medium Spicy', qty: 1, price: 299 },
    { name: 'Garlic Naan', desc: 'Regular', qty: 2, price: 138 },
    { name: 'Mango Lassi', desc: 'Sweet • Chilled', qty: 1, price: 129 }
  ];

  const handleReviewSubmit = () => {
    alert('Thank you for your valuable feedback! +50 Reward Points earned! 🎁');
    navigate('/menu');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-12">
      
      {/* Sticky Premium Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 py-4.5 shadow-premium flex items-center justify-between">
        <button
          onClick={() => navigate('/menu')}
          className="flex items-center gap-1.5 text-[#004D36] font-outfit font-bold text-xs bg-[#004D36]/5 hover:bg-[#004D36]/10 px-3 py-2 rounded-xl transition-all btn-bouncy"
        >
          <ArrowLeft className="w-4 h-4" />
          Menu
        </button>
        <div className="text-center">
          <h1 className="font-outfit font-black text-base text-[#004D36] tracking-tight">Track Order</h1>
          <p className="text-[10px] text-gray-400 font-lora uppercase tracking-wider">Order #{orderNumber}</p>
        </div>
        
        {/* Toggle mockup states directly for testing */}
        <div className="flex gap-1.5 bg-[#FAF8F5] p-1 border border-gray-200 rounded-xl scale-90">
          <button 
            onClick={() => setPipelineState(0)}
            className={`px-2 py-1 text-[8px] font-outfit font-bold rounded ${pipelineState === 0 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            Confirmed
          </button>
          <button 
            onClick={() => { setPipelineState(1); setOrderProgress(35); }}
            className={`px-2 py-1 text-[8px] font-outfit font-bold rounded ${pipelineState === 1 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            Track
          </button>
          <button 
            onClick={() => setPipelineState(2)}
            className={`px-2 py-1 text-[8px] font-outfit font-bold rounded ${pipelineState === 2 ? 'bg-[#004D36] text-white' : 'text-gray-400'}`}
          >
            Ready
          </button>
        </div>
      </header>

      {/* Main body card wrapper */}
      <main className="w-full max-w-md mx-auto px-4 mt-5 space-y-6">

        {/* STATE 0: Order Confirmed (Slide 6, Pane 13) */}
        {pipelineState === 0 && (
          <div className="space-y-6">
            <div className="bg-white border border-gray-200 rounded-[32px] p-6 text-center space-y-5 shadow-sm flex flex-col items-center">
              
              {/* Success checkmark bubble */}
              <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center border border-green-200 shadow-sm animate-bounce">
                <Check className="w-8 h-8 text-green-600 animate-pulse" strokeWidth={3.5} />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-2xl font-outfit font-extrabold text-[#004D36]">Order Confirmed!</h2>
                <p className="text-gray-500 text-xs font-lora">Payment received successfully. Chefs are notified.</p>
              </div>

              {/* Table details block */}
              <div className="w-full bg-[#FAF8F5] border border-gray-150 rounded-2xl p-4 text-left space-y-3.5 shadow-inner">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-[#004D36] rounded-xl flex items-center justify-center text-white font-outfit font-bold text-sm shadow">
                    T-05
                  </div>
                  <div>
                    <h4 className="font-outfit font-bold text-xs text-[#004D36]">Table T-05 • Garden Area</h4>
                    <p className="text-[9px] text-gray-500 leading-tight">4 Members • 12 Items • Order ID: {orderNumber}</p>
                  </div>
                </div>
                
                <div className="pt-2.5 border-t border-gray-200 text-[10px] text-gray-500 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#C5A880] flex-shrink-0" />
                  <span>Session Active: Your order is locked and kitchen KOT queue is loaded.</span>
                </div>
              </div>

              {/* What's Next pipeline cards list */}
              <div className="w-full text-left space-y-3.5 pt-2">
                <h3 className="font-outfit font-bold text-xs text-gray-500 uppercase tracking-wider">What's Next?</h3>
                
                {/* Pipeline 1 */}
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#004D36]/10 border border-[#004D36]/20 flex items-center justify-center text-[#004D36] font-outfit text-xs font-bold flex-shrink-0">
                    1
                  </div>
                  <div className="space-y-0.5 pt-0.5">
                    <h4 className="font-outfit font-bold text-xs text-gray-700 leading-tight">Preparing your order</h4>
                    <p className="text-[10px] text-gray-400">Our culinary team will start preparing your fresh gourmet shortly.</p>
                  </div>
                </div>

                {/* Pipeline 2 */}
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 font-outfit text-xs font-bold flex-shrink-0">
                    2
                  </div>
                  <div className="space-y-0.5 pt-0.5">
                    <h4 className="font-outfit font-bold text-xs text-gray-400 leading-tight">Order ready</h4>
                    <p className="text-[10px] text-gray-400">You'll receive a real-time ringing notification when plates are prepped.</p>
                  </div>
                </div>

                {/* Pipeline 3 */}
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 font-outfit text-xs font-bold flex-shrink-0">
                    3
                  </div>
                  <div className="space-y-0.5 pt-0.5">
                    <h4 className="font-outfit font-bold text-xs text-gray-400 leading-tight">Enjoy your meal!</h4>
                    <p className="text-[10px] text-gray-400">Taste the best culinary dining experience built by BiteBuddy.</p>
                  </div>
                </div>
              </div>

              {/* Action layout */}
              <div className="w-full space-y-2 pt-2">
                <button
                  onClick={() => setPipelineState(1)}
                  className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy"
                >
                  Track Order Live
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => navigate('/menu')}
                  className="w-full py-3.5 border border-[#C5A880] text-[#C5A880] font-outfit font-bold rounded-2xl hover:bg-gray-100 transition-all text-xs text-center"
                >
                  View Order Details
                </button>
              </div>

            </div>
          </div>
        )}

        {/* STATE 1: Live Order Tracking Pipeline (Slide 6, Pane 14) */}
        {pipelineState === 1 && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-6 shadow-sm">
              
              {/* Stepper Pipeline strip */}
              <div className="flex items-center justify-between px-2">
                {[
                  { label: 'Confirmed', done: true },
                  { label: 'Preparing', done: true, active: true },
                  { label: 'Ready', done: false },
                  { label: 'Served', done: false },
                  { label: 'Completed', done: false }
                ].map((step, idx) => (
                  <div key={idx} className="flex flex-col items-center space-y-1.5 relative flex-1">
                    <div className={`w-8 h-8 rounded-full border flex items-center justify-center font-outfit text-[10px] font-bold shadow-sm transition-all ${
                      step.active 
                        ? 'bg-[#004D36] border-[#004D36] text-white scale-110'
                        : step.done 
                          ? 'bg-green-500 border-green-500 text-white' 
                          : 'bg-white border-gray-200 text-gray-400'
                    }`}>
                      {step.done && !step.active ? '✓' : idx + 1}
                    </div>
                    <span className={`text-[8px] font-outfit font-bold uppercase tracking-wider ${
                      step.active ? 'text-[#004D36]' : 'text-gray-400'
                    }`}>
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Table Details Mini Block */}
              <div className="p-4 bg-[#FAF8F5] border border-gray-200 rounded-2xl flex justify-between items-center shadow-inner">
                <div className="space-y-0.5">
                  <h4 className="font-outfit font-bold text-xs text-[#004D36]">Table T-05 • Garden Area</h4>
                  <p className="text-[9px] text-gray-500 font-lora">4 Members • 12 Items • Order ID: {orderNumber}</p>
                </div>
                <span className="bg-[#004D36]/10 text-[#004D36] border border-[#004D36]/20 px-3 py-1 rounded-full text-[9px] font-outfit font-bold tracking-wider uppercase">
                  Dine-In
                </span>
              </div>

              {/* Animating Cooking Visual */}
              <div className="text-center space-y-4">
                <div className="relative w-32 h-32 mx-auto flex items-center justify-center rounded-full bg-[#004D36]/5 border-2 border-dashed border-[#C5A880]/30 shadow-inner">
                  {/* Mimic a boiling chef pot animation */}
                  <span className="text-6xl animate-pulse">👨‍🍳</span>
                  <div className="absolute inset-0 rounded-full border-2 border-[#004D36] border-t-transparent animate-spin" />
                </div>
                
                <div className="space-y-1">
                  <span className="bg-[#C5A880] text-white px-3 py-1 rounded-full text-[9px] font-outfit font-bold uppercase tracking-wider inline-block">Preparing Now</span>
                  <h3 className="font-outfit font-extrabold text-base text-[#004D36]">Our chefs are preparing your delicious food.</h3>
                  <p className="text-[10px] text-gray-400 font-lora">Estimated time remaining: <span className="font-outfit font-bold text-[#C5A880] text-xs">{timeLeft} - {timeLeft + 4} mins</span></p>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="w-full bg-gray-150 rounded-full h-2 shadow-inner">
                    <div 
                      className="bg-gradient-to-r from-[#004D36] to-[#0A6B4E] h-2 rounded-full transition-all duration-1000 shadow"
                      style={{ width: `${orderProgress}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[9px] font-outfit font-bold text-gray-400 uppercase tracking-wider px-0.5">
                    <span>Fresh Prep</span>
                    <span className="text-[#004D36]">{orderProgress}% Complete</span>
                  </div>
                </div>
              </div>

              {/* Itemized listing with prepare statuses */}
              <div className="space-y-2.5 pt-2">
                <div className="flex justify-between items-center">
                  <h4 className="font-outfit font-bold text-xs text-gray-500 uppercase tracking-wider">Order Items</h4>
                  <span className="text-[9px] text-[#C5A880] font-outfit font-bold">Kitchen Queue</span>
                </div>
                <div className="space-y-2 max-h-40 overflow-y-auto pr-1.5 custom-scrollbar">
                  {orderItems.map((item, idx) => (
                    <div key={idx} className="bg-white border border-gray-150 rounded-xl p-3 flex justify-between items-center shadow-sm">
                      <div className="space-y-0.5 text-left">
                        <h5 className="font-outfit font-bold text-xs text-gray-700 leading-tight">
                          <span className="text-[#004D36] font-extrabold mr-1">{item.qty}x</span>
                          {item.name}
                        </h5>
                        <p className="text-[8px] text-gray-400 font-lora">{item.desc}</p>
                      </div>
                      <span className="bg-[#C5A880]/15 text-[#C5A880] border border-[#C5A880]/20 px-2 py-0.5 rounded text-[8px] font-outfit font-bold uppercase tracking-wider animate-pulse flex items-center gap-1">
                        <span className="w-1 h-1 rounded-full bg-[#C5A880]" />
                        Preparing
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bell alert info note */}
              <div className="p-3 bg-[#FAF8F5] border border-gray-200/50 rounded-xl flex items-center gap-2.5">
                <Bell className="w-4.5 h-4.5 text-[#C5A880] animate-bounce" />
                <span className="text-[9px] text-gray-500 font-lora">We will notify you immediately once plates reach the waiter pass.</span>
              </div>

            </div>
          </div>
        )}

        {/* STATE 2: Order Ready & Feedback (Slide 6, Pane 15) */}
        {pipelineState === 2 && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-white border border-gray-200 rounded-[32px] p-6 space-y-6 shadow-sm flex flex-col items-center">
              
              {/* Ready Tick Ring */}
              <div className="relative">
                <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center border border-green-200 shadow">
                  <Check className="w-8 h-8 text-green-600" strokeWidth={3.5} />
                </div>
                <div className="absolute top-0 right-0 w-4 h-4 bg-green-400 rounded-full flex items-center justify-center text-[9px] font-bold text-white shadow">
                  🔔
                </div>
              </div>

              <div className="text-center space-y-1.5">
                <h2 className="text-2xl font-outfit font-extrabold text-[#004D36]">Order Ready!</h2>
                <p className="text-gray-500 text-xs font-lora">Your fresh, steaming food is ready to be served.</p>
              </div>

              {/* Table Details */}
              <div className="w-full bg-[#FAF8F5] border border-gray-150 rounded-2xl p-4 text-left space-y-1 shadow-inner text-xs">
                <div className="flex justify-between font-outfit font-bold text-[#004D36]">
                  <span>Table Number</span>
                  <span>T-05 (Garden Area)</span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>Diners Seated</span>
                  <span>4 Members</span>
                </div>
                <div className="flex justify-between text-gray-500">
                  <span>Items Prepared</span>
                  <span>12 Dishes</span>
                </div>
              </div>

              {/* Call Waiter & Received actions panel */}
              <div className="w-full p-4 border border-gray-150 rounded-2xl text-center space-y-3.5 bg-white">
                <p className="text-[10px] text-gray-500 leading-relaxed font-lora">
                  Please confirm when you receive your order on the table. Let us know if you need assistance.
                </p>
                <div className="space-y-2">
                  <button
                    onClick={() => {
                      alert('Awesome! Enjoy your meal! Thank you for dining with BiteBuddy! ❤️');
                      setPipelineState(0); // reset or back
                    }}
                    className="w-full py-4.5 bg-[#004D36] text-white font-outfit font-bold rounded-xl text-xs tracking-wider shadow hover:bg-[#0A6B4E] transition-all flex items-center justify-center gap-1.5 btn-bouncy"
                  >
                    <Check className="w-4 h-4" />
                    I've Received My Order
                  </button>
                  <button
                    onClick={() => alert('Waiter has been called! A service representative is on their way to Table T-05. 🛎️')}
                    className="w-full py-3.5 border border-[#C5A880] text-[#C5A880] font-outfit font-bold rounded-xl text-xs flex items-center justify-center gap-2 hover:bg-gray-100 transition-all"
                  >
                    <Bell className="w-4 h-4 text-[#C5A880]" />
                    Call Waiter
                  </button>
                </div>
              </div>

              {/* Quick initial feedback star review (Trigger to full review modules) */}
              <div className="w-full p-4 border border-gray-150 rounded-2xl text-center space-y-3.5 bg-white">
                <div className="space-y-1">
                  <h4 className="font-outfit font-bold text-xs text-gray-500 uppercase tracking-wider flex justify-center items-center gap-1.5">
                    <Smile className="w-4 h-4 text-[#C5A880]" />
                    How was your experience?
                  </h4>
                  <p className="text-[9px] text-gray-400 font-lora">Your feedback helps us serve you better every day.</p>
                </div>
                
                {/* 5 Star Selection */}
                <div className="flex items-center justify-center gap-2.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setRatingHover(star)}
                      onMouseLeave={() => setRatingHover(0)}
                      onClick={() => setRating(star)}
                      className="text-3xl active:scale-90 transition-all"
                    >
                      <Star 
                        className={`w-8 h-8 ${
                          star <= (ratingHover || rating) 
                            ? 'fill-[#C5A880] text-[#C5A880] scale-110' 
                            : 'text-gray-200'
                        } transition-all`} 
                      />
                    </button>
                  ))}
                </div>

                {rating > 0 && (
                  <button
                    onClick={handleReviewSubmit}
                    className="w-full py-3 bg-[#C5A880] hover:bg-[#B79A72] text-white font-outfit font-bold rounded-xl text-xs shadow-premium-gold transition-all btn-bouncy"
                  >
                    Submit Feedback & Earn Points!
                  </button>
                )}
              </div>

            </div>
          </div>
        )}

      </main>

    </div>
  );
}
