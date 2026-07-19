import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { menuAPI, orderAPI, customerAuthAPI } from '../lib/api';
import { 
  ShoppingBag, 
  Search, 
  Trash2, 
  MapPin, 
  Plus, 
  Minus, 
  Clipboard, 
  CheckCircle,
  CreditCard,
  Truck,
  LogIn,
  AlertCircle,
  X,
  Percent
} from 'lucide-react';

interface MenuItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  category: string;
  is_available: boolean;
  image_url?: string;
  preparation_time?: number;
}

interface CartItem {
  item: MenuItem;
  quantity: number;
  chefNote: string;
}

interface Address {
  id: string;
  address_type: 'home' | 'work' | 'other';
  address_line1: string;
  address_line2?: string;
  city: string;
  state?: string;
  postal_code: string;
}

export default function OrderPage() {
  const { isAuthenticated, user } = useAuthStore();
  const navigate = useNavigate();

  // Menu items & Categories
  const [categories, setCategories] = useState<string[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  // Cart
  const [cart, setCart] = useState<CartItem[]>([]);
  
  // Checkout & Customer Addresses
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [newAddress, setNewAddress] = useState({
    address_type: 'home' as const,
    address_line1: '',
    address_line2: '',
    city: '',
    state: '',
    postal_code: '',
  });
  
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cod'>('card');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<any | null>(null);

  // Coupon States
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponDiscount, setCouponDiscount] = useState(0); // in percent
  const [couponError, setCouponError] = useState<string | null>(null);

  // Modal State
  const [showMenuModal, setShowMenuModal] = useState(false);

  // Fetch Menu and Categories
  useEffect(() => {
    async function loadMenu() {
      try {
        setLoading(true);
        const [catsRes, itemsRes] = await Promise.all([
          menuAPI.getCategories(),
          menuAPI.getItems(),
        ]);
        
        const cats = (catsRes.data.data || []).map((c: any) => c.name);
        const menuItems = itemsRes.data.data || [];
        
        setCategories(['All', ...cats]);
        setItems(menuItems);
      } catch (err) {
        console.error('Failed to load menu items:', err);
      } finally {
        setLoading(false);
      }
    }
    loadMenu();
  }, []);

  // Fetch Addresses if Logged In
  useEffect(() => {
    if (isAuthenticated) {
      loadAddresses();
    }
  }, [isAuthenticated]);

  const loadAddresses = async () => {
    try {
      const res = await customerAuthAPI.getAddresses();
      const addrList = res.data.data || [];
      setAddresses(addrList);
      if (addrList.length > 0) {
        const defaultAddr = addrList.find((a: any) => a.is_default) || addrList[0];
        setSelectedAddressId(defaultAddr.id);
      }
    } catch (err) {
      console.error('Failed to load addresses:', err);
    }
  };

  // Cart Actions
  const addToCart = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.item.id === item.id);
      if (existing) {
        return prev.map((i) => 
          i.item.id === item.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { item, quantity: 1, chefNote: '' }];
    });
  };

  const updateQuantity = (itemId: string, amount: number) => {
    setCart((prev) => {
      return prev.map((i) => {
        if (i.item.id === itemId) {
          const newQty = i.quantity + amount;
          return newQty > 0 ? { ...i, quantity: newQty } : null;
        }
        return i;
      }).filter(Boolean) as CartItem[];
    });
  };

  const updateChefNote = (itemId: string, note: string) => {
    setCart((prev) => 
      prev.map((i) => i.item.id === itemId ? { ...i, chefNote: note } : i)
    );
  };

  const removeFromCart = (itemId: string) => {
    setCart((prev) => prev.filter((i) => i.item.id !== itemId));
  };

  const handleApplyCoupon = () => {
    setCouponError(null);
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    
    if (code === 'BITE10' || code === 'BITEBUDDY') {
      setCouponDiscount(10);
      setAppliedCoupon(code);
    } else if (code === 'WELCOME20') {
      setCouponDiscount(20);
      setAppliedCoupon(code);
    } else if (code === 'FREE50') {
      setCouponDiscount(50);
      setAppliedCoupon(code);
    } else {
      setCouponError('Invalid coupon code. Try BITE10, WELCOME20, or FREE50.');
      setCouponDiscount(0);
      setAppliedCoupon(null);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode('');
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCouponError(null);
  };

  const clearCart = () => {
    setCart([]);
    handleRemoveCoupon();
  };

  const subtotal = cart.reduce((sum, item) => sum + (item.item.price * item.quantity), 0);
  const discountAmount = appliedCoupon ? Number((subtotal * (couponDiscount / 100)).toFixed(2)) : 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const deliveryCharge = subtotal > 0 ? 50.00 : 0;
  const taxAmount = Number((discountedSubtotal * 0.05).toFixed(2));
  const total = discountedSubtotal + taxAmount + deliveryCharge;

  // Add Address Handler
  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddress.address_line1 || !newAddress.city || !newAddress.postal_code) {
      alert('Please fill out all required address fields.');
      return;
    }
    try {
      const res = await customerAuthAPI.addAddress({
        ...newAddress,
        is_default: addresses.length === 0,
      });
      const added = res.data.data;
      setAddresses((prev) => [...prev, added]);
      setSelectedAddressId(added.id);
      setShowNewAddressForm(false);
      setNewAddress({
        address_type: 'home',
        address_line1: '',
        address_line2: '',
        city: '',
        state: '',
        postal_code: '',
      });
    } catch (err) {
      console.error(err);
      alert('Failed to add address.');
    }
  };

  // Submit Order
  const handleCheckout = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/order' } } });
      return;
    }

    if (cart.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }

    const selectedAddr = addresses.find((a) => a.id === selectedAddressId);
    if (!selectedAddr) {
      setCheckoutError('Please select or add a delivery address.');
      return;
    }

    setCheckoutError(null);
    setCheckoutLoading(true);

    try {
      // 1. Create order
      const orderPayload = {
        customer_id: user?.id,
        order_type: 'delivery' as const,
        channel: 'online',
        discount_percent: couponDiscount,
        items: cart.map((c) => ({
          menu_item_id: c.item.id,
          name: c.item.name,
          quantity: c.quantity,
          unit_price: Number(c.item.price),
          chef_note: c.chefNote || undefined,
        })),
        delivery_address: {
          address_line1: selectedAddr.address_line1,
          address_line2: selectedAddr.address_line2,
          city: selectedAddr.city,
          state: selectedAddr.state,
          postal_code: selectedAddr.postal_code,
        },
        delivery_instructions: deliveryInstructions || undefined,
        delivery_charge: deliveryCharge,
      };

      const orderRes = await orderAPI.createOrder(orderPayload);
      const createdOrder = orderRes.data.order || orderRes.data.data;

      // 2. Pay order (simulated backend updates)
      if (paymentMethod === 'card') {
        await orderAPI.payOrder(createdOrder.id, {
          method: 'online_card',
          reference_id: `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`,
        });
      }

      setOrderSuccess({
        id: createdOrder.id,
        order_number: createdOrder.order_number,
        total: total,
        discount: discountAmount,
        coupon: appliedCoupon,
        address: `${selectedAddr.address_line1}, ${selectedAddr.city}`,
        payment: paymentMethod === 'card' ? 'Online Card (Paid)' : 'Cash on Delivery',
      });
      clearCart();
    } catch (err: any) {
      console.error(err);
      setCheckoutError(
        err.response?.data?.error?.message || 
        'Checkout failed. Please review your cart and details.'
      );
    } finally {
      setCheckoutLoading(false);
    }
  };

  // Filter menu items for modal
  const filteredItems = items.filter((item) => {
    const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (item.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch && item.is_available;
  });

  if (orderSuccess) {
    return (
      <div style={{ maxWidth: '600px', margin: '40px auto', width: '100%' }}>
        <div className="glass-panel animate-fade-in" style={{ padding: '40px', textAlign: 'center' }}>
          <div style={{ color: 'var(--success)', marginBottom: '24px' }}>
            <CheckCircle size={64} style={{ margin: '0 auto' }} />
          </div>
          <h2 style={{ fontSize: '2.2rem', marginBottom: '10px' }}>Order Confirmed!</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '30px' }}>
            Your delicious meal is being prepared. Tracking code: <strong style={{ color: 'var(--primary)' }}>{orderSuccess.order_number}</strong>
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
              <span style={{ color: 'var(--text-secondary)' }}>Deliver to:</span>
              <span style={{ fontWeight: '500' }}>{orderSuccess.address}</span>
            </div>
            {orderSuccess.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', color: 'var(--danger)' }}>
                <span>Discount Applied:</span>
                <span style={{ fontWeight: '600' }}>-₹{orderSuccess.discount.toFixed(2)} ({orderSuccess.coupon})</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Total Paid:</span>
              <span style={{ fontWeight: '600', color: 'var(--primary)' }}>₹{orderSuccess.total.toFixed(2)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Payment Method:</span>
              <span style={{ fontWeight: '500' }}>{orderSuccess.payment}</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '15px', justifyContent: 'center' }}>
            <button onClick={() => navigate('/dashboard')} className="btn btn-primary">
              Track in Dashboard
            </button>
            <button onClick={() => setOrderSuccess(null)} className="btn btn-secondary">
              Order Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
      
      {/* Page Title & Back link */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
        <div>
          <h1 style={{ fontSize: '2.2rem', fontFamily: 'var(--font-display)', margin: 0 }}>Order Food Delivery</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>
            Fresh restaurant recipes delivered straight to your home.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '30px', flexDirection: 'row', flexWrap: 'wrap' }}>
        
        {/* Left Column: Cart Items details */}
        <div style={{ flex: '1.2 1 500px' }}>
          <div className="glass-panel" style={{ padding: '30px', minHeight: '400px', display: 'flex', flexDirection: 'column' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '15px' }}>
              <h3 style={{ fontSize: '1.4rem', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ShoppingBag size={22} style={{ color: 'var(--primary)' }} />
                <span>Selected Dishes</span>
              </h3>
              <button 
                type="button" 
                onClick={() => setShowMenuModal(true)}
                className="btn btn-primary"
                style={{ padding: '8px 16px', fontSize: '0.85rem' }}
              >
                <Plus size={16} /> Explore Menu & Add Items
              </button>
            </div>

            {cart.length === 0 ? (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '40px 0', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '3rem', marginBottom: '15px' }}>🥡</div>
                <h4 style={{ color: 'var(--text-primary)', fontSize: '1.1rem', marginBottom: '8px' }}>Your Cart is Empty</h4>
                <p style={{ fontSize: '0.85rem', maxWidth: '350px', marginBottom: '20px', lineHeight: '1.4' }}>
                  Explore our premium culinary selection to add starters, mains, desserts, or drinks to your delivery order.
                </p>
                <button 
                  onClick={() => setShowMenuModal(true)}
                  className="btn btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                >
                  <Plus size={16} />
                  <span>Browse Menu Items</span>
                </button>
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                
                {/* Cart Items List */}
                <div style={{ marginBottom: '30px' }}>
                  {cart.map((cartItem) => (
                    <div key={cartItem.item.id} style={{ 
                      paddingBottom: '20px', 
                      borderBottom: '1px solid var(--border-glass)', 
                      marginBottom: '20px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                        <div>
                          <span style={{ fontWeight: '700', fontSize: '1.05rem', color: 'var(--text-primary)' }}>{cartItem.item.name}</span>
                          <span className="badge" style={{ fontSize: '0.65rem', marginLeft: '10px', background: 'rgba(0, 77, 54, 0.03)', border: '1px solid var(--border-glass)', padding: '2px 6px', textTransform: 'capitalize' }}>
                            {cartItem.item.category.replace('_', ' ')}
                          </span>
                        </div>
                        <button 
                          onClick={() => removeFromCart(cartItem.item.id)}
                          style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', display: 'flex', alignItems: 'center', transition: 'var(--transition-fast)' }}
                          title="Remove item"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>

                      {/* Quantity Toggles & Price */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(0, 77, 54, 0.03)', borderRadius: '6px', border: '1px solid var(--border-glass)', padding: '4px 10px' }}>
                          <button onClick={() => updateQuantity(cartItem.item.id, -1)} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                            <Minus size={14} />
                          </button>
                          <span style={{ fontSize: '0.95rem', minWidth: '20px', textAlign: 'center', fontWeight: '600' }}>{cartItem.quantity}</span>
                          <button onClick={() => updateQuantity(cartItem.item.id, 1)} style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                            <Plus size={14} />
                          </button>
                        </div>
                        <span style={{ fontWeight: '700', fontSize: '1.05rem', color: 'var(--primary)' }}>
                          ₹{(cartItem.item.price * cartItem.quantity).toFixed(2)}
                        </span>
                      </div>

                      {/* Chef Note */}
                      <input 
                        type="text"
                        placeholder="Add special instructions for chef (e.g. No onions, extra spicy)"
                        className="form-input"
                        style={{ marginTop: '12px', padding: '8px 12px', fontSize: '0.8rem' }}
                        value={cartItem.chefNote}
                        onChange={(e) => updateChefNote(cartItem.item.id, e.target.value)}
                      />
                    </div>
                  ))}
                </div>

                {/* Bottom of Cart Left Column: Coupons & Totals */}
                <div>
                  {/* Coupon Application Box */}
                  <div style={{ marginBottom: '25px', padding: '15px', background: 'rgba(0, 77, 54, 0.01)', border: '1px solid var(--border-glass)', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                      <Percent size={16} style={{ color: 'var(--primary)' }} />
                      <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Apply Promo / Coupon Code</span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input 
                        type="text"
                        placeholder="Try BITE10, WELCOME20, or FREE50"
                        className="form-input"
                        style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        disabled={appliedCoupon !== null}
                      />
                      {appliedCoupon ? (
                        <button 
                          type="button" 
                          onClick={handleRemoveCoupon} 
                          className="btn btn-secondary"
                          style={{ padding: '8px 16px', fontSize: '0.85rem', whiteSpace: 'nowrap' }}
                        >
                          Remove
                        </button>
                      ) : (
                        <button 
                          type="button" 
                          onClick={handleApplyCoupon} 
                          className="btn btn-primary"
                          style={{ padding: '8px 16px', fontSize: '0.85rem', whiteSpace: 'nowrap' }}
                        >
                          Apply
                        </button>
                      )}
                    </div>
                    {couponError && <p style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '6px', margin: '6px 0 0 0' }}>{couponError}</p>}
                    {appliedCoupon && <p style={{ color: 'var(--success)', fontSize: '0.75rem', marginTop: '6px', margin: '6px 0 0 0', fontWeight: '600' }}>✓ Promo Applied: {appliedCoupon} ({couponDiscount}% off!)</p>}
                  </div>

                  {/* Totals Summary */}
                  <div style={{ background: 'rgba(0, 77, 54, 0.03)', border: '1px solid var(--border-glass)', padding: '20px', borderRadius: 'var(--radius-md)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '0.9rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Cart Subtotal:</span>
                      <span>₹{subtotal.toFixed(2)}</span>
                    </div>
                    {appliedCoupon && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '0.9rem', color: 'var(--danger)' }}>
                        <span style={{ fontWeight: '500' }}>Coupon Discount ({couponDiscount}%):</span>
                        <span>-₹{discountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '0.9rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Delivery Surcharges:</span>
                      <span>₹{deliveryCharge.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px', fontSize: '0.9rem' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Government Taxes (5%):</span>
                      <span>₹{taxAmount.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: '800', fontSize: '1.25rem', borderTop: '1px solid var(--border-glass)', paddingTop: '12px', marginTop: '12px' }}>
                      <span>Grand Total:</span>
                      <span style={{ color: 'var(--primary)', fontFamily: 'var(--font-display)' }}>₹{total.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>

        {/* Right Column: Address details and Checkout CTA */}
        <div style={{ flex: '1 1 350px' }}>
          <div className="glass-panel" style={{ padding: '30px', position: 'sticky', top: '100px' }}>
            <h3 style={{ fontSize: '1.4rem', borderBottom: '1px solid var(--border-glass)', paddingBottom: '15px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <MapPin size={22} style={{ color: 'var(--primary)' }} />
              <span>Checkout details</span>
            </h3>

            {cart.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Please select dishes from the menu to configure delivery coordinates.
              </div>
            ) : (
              <div>
                <h4 style={{ fontSize: '1rem', marginBottom: '12px', borderBottom: '1px solid var(--border-glass)', paddingBottom: '6px' }}>
                  Delivery Address
                </h4>

                {/* Saved Address Selection / Form */}
                {addresses.length === 0 && !showNewAddressForm ? (
                  <div style={{ marginBottom: '20px' }}>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
                      No delivery addresses saved yet.
                    </p>
                    <button 
                      onClick={() => setShowNewAddressForm(true)}
                      className="btn btn-secondary"
                      style={{ width: '100%', fontSize: '0.8rem', padding: '8px' }}
                    >
                      <Plus size={14} /> Add New Address
                    </button>
                  </div>
                ) : showNewAddressForm ? (
                  <form onSubmit={handleAddAddress} style={{ background: 'rgba(0, 77, 54, 0.03)', padding: '15px', borderRadius: '8px', border: '1px solid var(--border-glass)', marginBottom: '20px' }}>
                    <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                      <span style={{ fontSize: '0.9rem', fontWeight: '600' }}>Save Coordinates</span>
                      <button type="button" onClick={() => setShowNewAddressForm(false)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}>
                        Cancel
                      </button>
                    </div>

                    <div className="form-group" style={{ marginBottom: '10px' }}>
                      <input 
                        placeholder="Street Address Line 1 (Required)"
                        className="form-input"
                        style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                        value={newAddress.address_line1}
                        onChange={(e) => setNewAddress(prev => ({ ...prev, address_line1: e.target.value }))}
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: '10px' }}>
                      <input 
                        placeholder="Apartment, Suite, Unit (Optional)"
                        className="form-input"
                        style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                        value={newAddress.address_line2}
                        onChange={(e) => setNewAddress(prev => ({ ...prev, address_line2: e.target.value }))}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
                      <input 
                        placeholder="City"
                        className="form-input"
                        style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                        value={newAddress.city}
                        onChange={(e) => setNewAddress(prev => ({ ...prev, city: e.target.value }))}
                      />
                      <input 
                        placeholder="Postal Code"
                        className="form-input"
                        style={{ padding: '8px 12px', fontSize: '0.85rem' }}
                        value={newAddress.postal_code}
                        onChange={(e) => setNewAddress(prev => ({ ...prev, postal_code: e.target.value }))}
                      />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '8px', fontSize: '0.8rem' }}>
                      Save Address
                    </button>
                  </form>
                ) : (
                  <div className="form-group" style={{ marginBottom: '20px' }}>
                    <select 
                      value={selectedAddressId} 
                      onChange={(e) => setSelectedAddressId(e.target.value)}
                      className="form-input"
                    >
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.address_type.toUpperCase()}: {a.address_line1}, {a.city}
                        </option>
                      ))}
                    </select>
                    <button 
                      onClick={() => setShowNewAddressForm(true)}
                      style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', fontSize: '0.8rem', textAlign: 'left', marginTop: '4px', padding: 0 }}
                    >
                      + Add another delivery address
                    </button>
                  </div>
                )}

                {/* Driver Instructions */}
                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label className="form-label">Delivery Instructions</label>
                  <input 
                    type="text"
                    placeholder="e.g. Ring bell, leave at front door, call on arrival"
                    className="form-input"
                    value={deliveryInstructions}
                    onChange={(e) => setDeliveryInstructions(e.target.value)}
                  />
                </div>

                {/* Payment Selector */}
                <div className="form-group" style={{ marginBottom: '25px' }}>
                  <label className="form-label">Payment Method</label>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button 
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid',
                        borderColor: paymentMethod === 'card' ? 'var(--primary)' : 'var(--border-glass)',
                        background: paymentMethod === 'card' ? 'rgba(0, 77, 54, 0.08)' : 'transparent',
                        color: paymentMethod === 'card' ? 'var(--primary)' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        fontSize: '0.85rem'
                      }}
                    >
                      <CreditCard size={14} /> Card (Simulated)
                    </button>
                    <button 
                      type="button"
                      onClick={() => setPaymentMethod('cod')}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid',
                        borderColor: paymentMethod === 'cod' ? 'var(--primary)' : 'var(--border-glass)',
                        background: paymentMethod === 'cod' ? 'rgba(0, 77, 54, 0.08)' : 'transparent',
                        color: paymentMethod === 'cod' ? 'var(--primary)' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        fontSize: '0.85rem'
                      }}
                    >
                      <Truck size={14} /> Cash On Delivery
                    </button>
                  </div>
                </div>

                {checkoutError && (
                  <div style={{ display: 'flex', gap: '8px', color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '20px' }}>
                    <AlertCircle size={18} style={{ flexShrink: 0 }} />
                    <span>{checkoutError}</span>
                  </div>
                )}

                {/* Place Order CTA */}
                <button
                  onClick={handleCheckout}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '14px 0' }}
                  disabled={checkoutLoading}
                >
                  {checkoutLoading ? (
                    <div className="spinner" style={{ width: '20px', height: '20px', borderWidth: '2px' }}></div>
                  ) : (
                    <span>Place Delivery Order</span>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Modern Glassmorphic Menu Explorer Modal */}
      {showMenuModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(15px)',
          WebkitBackdropFilter: 'blur(15px)',
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }} onClick={() => setShowMenuModal(false)}>
          <div className="glass-panel animate-fade-in" style={{
            maxWidth: '900px',
            width: '100%',
            maxHeight: '85vh',
            overflowY: 'auto',
            padding: '30px',
            position: 'relative',
            background: 'rgba(250, 248, 245, 0.98)',
            border: '1px solid var(--border-glass)',
            boxShadow: 'var(--shadow-glass)'
          }} onClick={(e) => e.stopPropagation()}>
            
            {/* Close Button */}
            <button 
              onClick={() => setShowMenuModal(false)}
              style={{
                position: 'absolute',
                top: '20px',
                right: '20px',
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'var(--transition-fast)',
                padding: 0
              }}
            >
              <X size={24} />
            </button>

            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '15px', paddingRight: '30px' }}>
              <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)', margin: 0 }}>Add Dishes to Order</h2>
              
              {/* Search */}
              <div style={{ position: 'relative', width: '250px' }}>
                <Search size={18} style={{ 
                  position: 'absolute', 
                  left: '12px', 
                  top: '50%', 
                  transform: 'translateY(-50%)', 
                  color: 'var(--text-muted)' 
                }} />
                <input
                  type="text"
                  placeholder="Search dishes..."
                  className="form-input"
                  style={{ paddingLeft: '38px', paddingRight: '12px', paddingTop: '8px', paddingBottom: '8px' }}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {/* Category Tabs */}
            <div style={{ 
              display: 'flex', 
              gap: '10px', 
              overflowX: 'auto', 
              paddingBottom: '12px',
              marginBottom: '20px',
              borderBottom: '1px solid var(--border-glass)'
            }}>
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '20px',
                    border: '1px solid',
                    borderColor: selectedCategory === cat ? 'var(--primary)' : 'var(--border-glass)',
                    background: selectedCategory === cat ? 'rgba(255, 107, 53, 0.1)' : 'transparent',
                    color: selectedCategory === cat ? 'var(--primary)' : 'var(--text-secondary)',
                    fontWeight: '600',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    textTransform: 'capitalize',
                    transition: 'var(--transition-fast)'
                  }}
                >
                  {cat.replace('_', ' ')}
                </button>
              ))}
            </div>

            {/* Grid of Dishes */}
            {loading ? (
              <div className="flex-center" style={{ padding: '60px' }}>
                <div className="spinner"></div>
              </div>
            ) : filteredItems.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                No items found matching the selected filters.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '20px' }}>
                {filteredItems.map((item) => (
                  <div key={item.id} className="glass-card" style={{ 
                    padding: '16px', 
                    display: 'flex', 
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    border: '1px solid var(--border-glass)'
                  }}>
                    <div>
                      <h4 style={{ fontSize: '1rem', fontWeight: '800', marginBottom: '6px', color: 'var(--primary)' }}>{item.name}</h4>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', height: '40px', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '12px', lineHeight: '1.3' }}>
                        {item.description || 'Delicious gourmet chef-prepared recipe.'}
                      </p>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', borderTop: '1px solid var(--border-glass)', paddingTop: '10px' }}>
                      <span style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--primary)' }}>
                        ₹{Number(item.price).toFixed(2)}
                      </span>
                      <button 
                        onClick={() => addToCart(item)}
                        className="btn btn-primary"
                        style={{ padding: '4px 10px', fontSize: '0.75rem', borderRadius: 'var(--radius-sm)' }}
                      >
                        Add to Cart
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
