import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, ShoppingBag, Clock, Sparkles, Percent, Tag, 
  CreditCard, RefreshCw, Trash2, Plus, Minus, Check, ChevronRight 
} from 'lucide-react';
import { useCartStore } from '../store/cartStore';
import { useAuthStore } from '../store/authStore';
import { useSessionStore } from '../store/sessionStore';
import { orderAPI } from '../lib/api';

export default function CartPage() {
  const navigate = useNavigate();
  const { items, removeItem, updateQuantity, updateInstructions, clearCart, getTotalPrice } = useCartStore();
  const { user } = useAuthStore();
  const { sessionCode, sessionId, memberId } = useSessionStore();
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [promoApplied, setPromoApplied] = useState(false);
  
  // Payment option: 'now' (Pay Now) or 'later' (Pay Later)
  const [paymentOption, setPaymentOption] = useState<'now' | 'later'>('now');

  // Chef note open state
  const [chefNoteOpen, setChefNoteOpen] = useState(false);
  const [generalChefNote, setGeneralChefNote] = useState('');

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (promoCode.trim().toUpperCase() === 'BITEBUDDY') {
      setDiscountAmount(60);
      setPromoApplied(true);
    } else {
      alert('Invalid promo code! Try using "BITEBUDDY" to save ₹60.');
    }
  };

  const handleCheckout = async () => {
    if (items.length === 0) return;

    setIsSubmitting(true);
    try {
      // If there's an active dining session, place order directly
      if (sessionCode) {
        const orderData: any = {
          order_type: 'dine_in',
          session_id: sessionId,
          member_id: memberId,
          is_session_order: true,
          channel: 'dine_in',
          items: items.map((item) => ({
            menu_item_id: item.menu_item_id,
            item_name: item.name,
            quantity: item.quantity,
            unit_price: item.price,
            chef_note: item.special_instructions || generalChefNote || undefined
          })),
        };

        // Attach payment status based on pay now / pay later
        if (paymentOption === 'later') {
          orderData.payment_status = 'pending';
        }

                await orderAPI.createOrder(orderData);
        clearCart();
        alert('Order placed successfully! Sending to the kitchen... 🍕');
        navigate(`/session/${sessionCode}`);
      } else {
        // For online orders, redirect to checkout
        if (!user) {
          navigate('/login?redirect=/cart');
          return;
        }
        navigate('/checkout');
      }
    } catch (error: any) {
      console.error('Failed to create order:', error);
      alert(error.response?.data?.error || 'Failed to place order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const subtotal = getTotalPrice();
  const gst = Number((subtotal * 0.05).toFixed(2));
  const restaurantCharges = subtotal > 0 ? 20 : 0;
  const totalAmount = Math.max(0, subtotal + gst + restaurantCharges - discountAmount);
  const cartItemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  // Recommendations emulated for Slide 4 Pane 9 layout
  const aiCombos = [
    { name: 'Dal Tadka + Naan', original: 280, price: 229, save: 51, image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=150&q=80' },
    { name: 'Biryani + Raita', original: 410, price: 349, save: 61, image: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=150&q=80' },
    { name: 'Pizza + Coke', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=150&q=80', original: 340, price: 279, save: 61 }
  ];

  const peopleAlsoOrdered = [
    { name: 'Paneer Tikka', price: 189 },
    { name: 'Masala Papad', price: 49 },
    { name: 'Lassi (Sweet)', price: 99 },
    { name: 'Onion Salad', price: 39 }
  ];

  const upsellingItems = [
    { name: 'Garlic Naan', price: 69, desc: 'Most Added', original: 89 },
    { name: 'Cold Drink (300ml)', price: 45, desc: 'Popular', original: 60 },
    { name: 'Chocolate Brownie', price: 109, desc: "Chef's Pick", original: 149 }
  ];

  const handleQuickAdd = (itemName: string, price: number) => {
    useCartStore.getState().addItem({
      menu_item_id: `quick-${itemName.toLowerCase().replace(/\s+/g, '-')}`,
      name: itemName,
      price: price,
      quantity: 1
    });
    alert(`${itemName} added to your cart! 🛍️`);
  };

  if (items.length === 0 && !sessionCode) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col justify-center items-center p-6 text-center font-lora">
        <div className="w-20 h-20 bg-[#FAF8F5] border border-dashed border-[#C5A880] rounded-full flex items-center justify-center shadow-inner mb-6 animate-bounce">
          <ShoppingBag className="w-10 h-10 text-[#004D36]" strokeWidth={1.5} />
        </div>
        <h2 className="text-2xl font-outfit font-extrabold text-[#004D36] mb-2">Your Cart is Empty</h2>
        <p className="text-gray-500 text-sm max-w-xs mb-8 leading-relaxed">
          Add some delicious items from our digital menu to proceed with your smart checkout.
        </p>
        <Link
          to="/menu"
          className="px-8 py-4 bg-[#004D36] text-white font-outfit font-bold rounded-2xl shadow-premium hover:bg-[#0A6B4E] transition-all btn-bouncy"
        >
          Browse Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-36">
      
      {/* Sticky Premium Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 py-4.5 shadow-premium flex items-center justify-between">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-[#004D36] font-outfit font-bold text-xs bg-[#004D36]/5 hover:bg-[#004D36]/10 px-3 py-2 rounded-xl transition-all btn-bouncy"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="text-center">
          <h1 className="font-outfit font-black text-base text-[#004D36] tracking-tight">Your Cart</h1>
          <p className="text-[10px] text-gray-400 font-lora uppercase tracking-wider">{items.length} personal items</p>
        </div>
        <div className="w-16"></div>
      </header>

      {/* Cart Page content viewport */}
      <div className="w-full max-w-md mx-auto px-4 mt-5 space-y-6">
        
        {/* Real-time details updates banner */}
        <div className="p-3 bg-green-50 border border-green-200/50 rounded-2xl flex items-center gap-2.5 shadow-sm">
          <RefreshCw className="w-4 h-4 text-green-600 animate-spin-slow" />
          <span className="text-[10px] font-outfit font-bold text-green-700 uppercase tracking-wider">
            Live Update: Prices and availability are real-time
          </span>
        </div>

        {/* Cart Listing */}
        {items.length === 0 ? (
          <div className="p-6 bg-white rounded-[28px] border border-gray-150 text-center italic text-gray-500 shadow-sm text-xs font-lora">
            Your personal order queue is empty. Choose some dishes!
          </div>
        ) : (
          <div className="space-y-3.5">
            {items.map((item) => (
              <div 
                key={item.menu_item_id} 
                className="bg-white border border-gray-200 rounded-[28px] p-4 space-y-4 shadow-sm hover:border-[#004D36]/10 transition-all"
              >
                <div className="flex justify-between items-start gap-4">
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#FAF8F5] relative flex-shrink-0 shadow-inner">
                    {/* Fallback image */}
                    <div className="w-full h-full bg-gradient-to-tr from-[#004D36]/10 to-[#C5A880]/15 flex items-center justify-center text-3xl">
                      🍲
                    </div>
                  </div>

                  {/* Details */}
                  <div className="flex-grow space-y-1">
                    <div className="flex justify-between items-start">
                      <h4 className="font-outfit font-extrabold text-sm text-[#004D36] leading-snug">{item.name}</h4>
                      <button 
                        onClick={() => removeItem(item.menu_item_id)}
                        className="text-gray-300 hover:text-red-500 transition-all p-0.5"
                        title="Remove Item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    
                    <p className="text-[10px] text-gray-400 font-lora">
                      Medium Spicy • Regular Portion
                    </p>
                    
                    <span className="font-outfit font-bold text-sm text-[#004D36] block">₹{item.price}</span>
                  </div>
                </div>

                {/* Qty count + modifier total line */}
                <div className="flex justify-between items-center pt-2.5 border-t border-gray-100 text-xs">
                  <div className="flex items-center gap-2.5 bg-[#FAF8F5] border border-gray-150 rounded-xl px-2.5 py-1 shadow-inner scale-95 origin-left">
                    <button
                      onClick={() => updateQuantity(item.menu_item_id, Math.max(1, item.quantity - 1))}
                      className="w-5.5 h-5.5 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-[#004D36] font-bold"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-outfit font-black text-xs text-[#004D36] min-w-[12px] text-center">{item.quantity}</span>
                    <button
                      onClick={() => updateQuantity(item.menu_item_id, item.quantity + 1)}
                      className="w-5.5 h-5.5 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-[#004D36] font-bold"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <span className="text-gray-400 font-lora">
                    Subtotal: <span className="font-outfit font-black text-[#004D36] text-xs">₹{(item.price * item.quantity).toFixed(2)}</span>
                  </span>
                </div>

                {/* Per-item specific Chef's note */}
                <div>
                  <input
                    type="text"
                    value={item.special_instructions || ''}
                    onChange={(e) => updateInstructions(item.menu_item_id, e.target.value)}
                    placeholder="Add special instructions (e.g. Less spicy, no butter)..."
                    className="w-full px-3 py-2 bg-[#FAF8F5] border border-gray-200/50 rounded-xl text-[10px] placeholder-gray-400 font-lora focus:outline-none focus:ring-1 focus:ring-[#004D36]"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Dynamic global Chef note trigger */}
        {items.length > 0 && (
          <div className="glass-panel p-4.5 rounded-[24px] border border-gray-200/50 shadow-sm">
            <button
              type="button"
              onClick={() => setChefNoteOpen(!chefNoteOpen)}
              className="w-full flex justify-between items-center text-xs font-outfit font-bold text-[#004D36]"
            >
              <span className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#C5A880]" />
                Add a general note for the chef
              </span>
              <span className="text-[10px] text-[#C5A880] uppercase tracking-wider font-semibold">Optional</span>
            </button>
            {chefNoteOpen && (
              <textarea
                rows={2}
                value={generalChefNote}
                onChange={(e) => setGeneralChefNote(e.target.value)}
                maxLength={200}
                className="w-full px-3.5 py-2.5 mt-3.5 bg-white border border-gray-150 rounded-xl text-xs placeholder-gray-400 font-lora focus:outline-none focus:ring-2 focus:ring-[#004D36]/10"
                placeholder="E.g. Table order should come together, serve dessert at the end..."
              />
            )}
          </div>
        )}

        {/* Promo code application block */}
        {items.length > 0 && (
          <form onSubmit={handleApplyPromo} className="glass-panel p-4.5 rounded-[24px] border border-gray-200/50 shadow-sm space-y-3">
            <label className="block text-xs font-outfit font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
              <Percent className="w-4 h-4 text-[#C5A880]" />
              Apply Promo Code
            </label>
            <div className="flex gap-2">
              <div className="relative flex-grow shadow-inner rounded-xl bg-[#FAF8F5] border border-gray-150">
                <Tag className="absolute left-3 top-3 w-4 h-4 text-[#C5A880]" />
                <input
                  type="text"
                  placeholder="Enter code (e.g. BITEBUDDY)"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 bg-transparent border-none text-xs placeholder-gray-400 focus:outline-none font-outfit font-bold"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#004D36] text-white font-outfit font-bold rounded-xl text-xs shadow hover:bg-[#0A6B4E] transition-all active:scale-95 btn-bouncy"
              >
                Apply
              </button>
            </div>
            {promoApplied && (
              <div className="text-[10px] text-green-600 font-outfit font-bold flex items-center gap-1 animate-pulse">
                <Check className="w-3.5 h-3.5" />
                Promo "BITEBUDDY" applied successfully! Saved ₹60.00
              </div>
            )}
          </form>
        )}

        {/* Bill summary details card */}
        {items.length > 0 && (
          <div className="bg-white border border-gray-200 rounded-[28px] p-5.5 space-y-4.5 shadow-sm">
            <h3 className="font-outfit font-black text-sm text-[#004D36] tracking-tight">Order Bill Details</h3>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Subtotal ({items.length} items)</span>
                <span className="font-outfit font-bold text-gray-700">₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400">GST (5% SGST + CGST)</span>
                <span className="font-outfit font-bold text-gray-700">₹{gst}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-400">Restaurant Charges</span>
                <span className="font-outfit font-bold text-gray-700">₹{restaurantCharges.toFixed(2)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between items-center text-green-600 font-semibold">
                  <span>Special Promo Discount</span>
                  <span>-₹{discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="border-t border-gray-100 pt-3 flex justify-between items-center">
                <span className="font-outfit font-extrabold text-sm text-[#004D36]">Total Amount</span>
                <span className="font-outfit font-black text-xl text-[#004D36]">
                  ₹{totalAmount.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Dine-In Payment Options Selector (Slide 4, Pane 8) */}
        {items.length > 0 && sessionCode && (
          <div className="space-y-3">
            <label className="block text-xs font-outfit font-bold text-gray-500 uppercase tracking-wider">
              Choose Payment Option
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentOption('now')}
                className={`p-4.5 rounded-2xl border text-left flex flex-col justify-between h-28 relative ${
                  paymentOption === 'now'
                    ? 'border-[#004D36] bg-[#004D36]/5 ring-2 ring-[#004D36]'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <CreditCard className={`w-5 h-5 ${paymentOption === 'now' ? 'text-[#004D36]' : 'text-gray-400'}`} />
                <div>
                  <div className="font-outfit font-bold text-xs text-[#004D36]">Pay Now</div>
                  <div className="text-[9px] text-gray-500 leading-tight mt-0.5">Pay securely now & enjoy fast kitchen dispatch</div>
                </div>
                {paymentOption === 'now' && (
                  <div className="absolute top-2 right-2 w-4.5 h-4.5 bg-[#004D36] rounded-full flex items-center justify-center shadow">
                    <Check className="w-3 text-white" />
                  </div>
                )}
              </button>
              <button
                type="button"
                onClick={() => setPaymentOption('later')}
                className={`p-4.5 rounded-2xl border text-left flex flex-col justify-between h-28 relative ${
                  paymentOption === 'later'
                    ? 'border-[#004D36] bg-[#004D36]/5 ring-2 ring-[#004D36]'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <Clock className={`w-5 h-5 ${paymentOption === 'later' ? 'text-[#004D36]' : 'text-gray-400'}`} />
                <div>
                  <div className="font-outfit font-bold text-xs text-[#004D36]">Pay Later</div>
                  <div className="text-[9px] text-gray-500 leading-tight mt-0.5">Dine first, pay after your meal at session checkout</div>
                </div>
                {paymentOption === 'later' && (
                  <div className="absolute top-2 right-2 w-4.5 h-4.5 bg-[#004D36] rounded-full flex items-center justify-center shadow">
                    <Check className="w-3 text-white" />
                  </div>
                )}
              </button>
            </div>
          </div>
        )}

        {/* AI Recommendations & Upselling Blocks (Slide 4, Pane 9) */}
        {items.length > 0 && (
          <div className="space-y-4">
            
            {/* Combo carousel */}
            <div className="space-y-2.5">
              <div className="flex justify-between items-center px-1">
                <div className="flex items-center gap-1.5 font-outfit font-extrabold text-sm text-[#004D36]">
                  <Sparkles className="w-4.5 h-4.5 text-[#C5A880]" />
                  AI Picks Combos
                </div>
                <span className="text-[8px] text-[#C5A880] font-outfit font-bold uppercase tracking-wider">Perfect match</span>
              </div>

              <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none">
                {aiCombos.map((combo, idx) => (
                  <div 
                    key={idx} 
                    className="flex-shrink-0 w-36 bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm flex flex-col justify-between"
                  >
                    <div className="h-20 bg-gray-150 relative">
                      <img src={combo.image} alt={combo.name} className="w-full h-full object-cover" />
                      <div className="absolute top-1.5 left-1.5 bg-green-500 text-white font-outfit font-bold text-[7px] px-1 rounded shadow scale-90">
                        Save ₹{combo.save}
                      </div>
                    </div>
                    <div className="p-2.5 space-y-1.5 text-center flex-grow flex flex-col justify-between">
                      <div>
                        <h4 className="font-outfit font-bold text-[10px] text-gray-700 leading-tight line-clamp-1">{combo.name}</h4>
                        <div className="flex items-center justify-center gap-1 text-[9px] mt-0.5">
                          <span className="text-gray-400 line-through">₹{combo.original}</span>
                          <span className="font-outfit font-black text-[#004D36]">₹{combo.price}</span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleQuickAdd(combo.name, combo.price)}
                        className="w-full py-1 bg-[#004D36]/5 hover:bg-[#004D36] text-[#004D36] hover:text-white border border-[#004D36]/10 font-outfit font-bold text-[8px] rounded-lg transition-all"
                      >
                        + Add Combo
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* People also ordered horizontal quick-add strip */}
            <div className="space-y-2.5">
              <div className="flex justify-between items-center px-1">
                <h3 className="font-outfit font-extrabold text-xs text-[#004D36] tracking-tight">People also ordered</h3>
                <span className="text-[8px] text-gray-400 font-lora">Popular additions</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1.5 scrollbar-none">
                {peopleAlsoOrdered.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleQuickAdd(item.name, item.price)}
                    className="flex-shrink-0 px-3.5 py-2 bg-white border border-gray-200 rounded-xl font-outfit font-bold text-[10px] text-gray-600 hover:border-[#004D36]/30 flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                  >
                    <span>{item.name}</span>
                    <span className="text-[#C5A880]">•</span>
                    <span>₹{item.price}</span>
                    <span className="w-4 h-4 bg-[#004D36]/5 rounded-full flex items-center justify-center text-[#004D36] text-xs font-black">+</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Upgrade your order blocks */}
            <div className="space-y-2.5">
              <div className="flex justify-between items-center px-1">
                <h3 className="font-outfit font-extrabold text-xs text-[#004D36] tracking-tight">Upgrade Your Meal</h3>
                <span className="text-[8px] text-green-600 font-outfit font-bold uppercase tracking-wider animate-pulse">Save More</span>
              </div>
              <div className="space-y-2.5">
                {upsellingItems.map((upgrade, idx) => (
                  <div 
                    key={idx} 
                    className="bg-white border border-gray-250/50 rounded-2xl p-3.5 flex justify-between items-center shadow-sm"
                  >
                    <div className="space-y-0.5">
                      <span className="bg-orange-50 text-orange-700 px-2 py-0.5 rounded text-[8px] font-outfit font-bold uppercase tracking-wider scale-90 origin-left inline-block">
                        {upgrade.desc}
                      </span>
                      <h4 className="font-outfit font-bold text-xs text-gray-700">{upgrade.name}</h4>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-[10px] text-gray-400 line-through block">₹{upgrade.original}</span>
                        <span className="font-outfit font-black text-xs text-[#004D36]">₹{upgrade.price}</span>
                      </div>
                      <button
                        onClick={() => handleQuickAdd(upgrade.name, upgrade.price)}
                        className="px-4 py-2 bg-[#004D36] hover:bg-[#0A6B4E] text-white font-outfit font-bold text-[10px] rounded-lg transition-all shadow active:scale-95"
                      >
                        + Add Upgrade
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}

      </div>

      {/* FLOATING ACTION BOTTOM STICKY CART ACTIONS FOOTER */}
      {items.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-35 px-4 pb-6 pt-4 bg-gradient-to-t from-[#FAF8F5] via-[#FAF8F5]/95 to-transparent">
          <div className="max-w-md mx-auto bg-white border border-gray-200 rounded-[24px] p-4 flex items-center justify-between shadow-premium-hover">
            <div>
              <p className="text-[10px] text-gray-400 font-lora">{cartItemCount} items selected</p>
              <p className="font-outfit font-black text-base text-[#004D36]">₹{totalAmount.toFixed(2)}</p>
            </div>
            
            <button
              onClick={handleCheckout}
              disabled={isSubmitting}
              className="px-7 py-3.5 bg-[#004D36] hover:bg-[#0A6B4E] disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-outfit font-bold rounded-xl text-xs tracking-wider shadow-premium uppercase flex items-center justify-center gap-1.5 btn-bouncy"
            >
              {isSubmitting ? (
                <>
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  Sending...
                </>
              ) : (
                <>
                  {sessionCode ? 'Submit to Kitchen' : 'Proceed to Checkout'}
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
