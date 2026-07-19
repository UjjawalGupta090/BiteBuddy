import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { 
  Search, SlidersHorizontal, Star, Heart, Info, 
  Minus, Plus, ChevronDown, ChevronUp, ShoppingBag, ArrowLeft, Bell
} from 'lucide-react';
import { menuAPI, api, sessionAPI } from '../lib/api';
import { useSessionStore, type CartItem } from '../store/sessionStore';

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  is_available: boolean;
  image_url?: string;
  preparation_time?: number;
  // Custom properties emulated dynamically
  calories?: number;
  is_veg?: boolean;
  rating?: number;
  reviews_count?: number;
  allergens?: string[];
}

export default function DineInMenuPage() {
  const { sessionCode } = useParams<{ sessionCode: string }>();
  const navigate = useNavigate();
  const sessionId = useSessionStore((state) => state.sessionId);
  const memberId = useSessionStore((state) => state.memberId);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCuisine, setSelectedCuisine] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const cart = useSessionStore((state) => state.cart);
  const addToCart = useSessionStore((state) => state.addToCart);
  const handleUpdateCartQuantity = useSessionStore((state) => state.updateCartQuantity);
  const clearCart = useSessionStore((state) => state.clearCart);
  
  // Customizer Sheet state
  const [activeCustomizingItem, setActiveCustomizingItem] = useState<MenuItem | null>(null);
  const [chefNote, setChefNote] = useState('');
  const [allergensNote, setAllergensNote] = useState('');
  const [customizerQuantity, setCustomizerQuantity] = useState(1);
  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [likedDishes, setLikedDishes] = useState<string[]>([]);
  const [toasts, setToasts] = useState<any[]>([]);
  const prevOrdersRef = useRef<any[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const diningMode = useSessionStore((state) => state.diningMode);
  const [session, setSession] = useState<any>(null);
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

  const triggerToast = (newToast: any) => {
    setToasts((prev) => [...prev, newToast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
    }, 5000);
  };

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

  // Check session status periodically
  useEffect(() => {
    if (!sessionCode) return;
    const checkSessionStatus = async () => {
      try {
        const response = await sessionAPI.getSession(sessionCode);
        const sessionData = response.data;
        setSession(sessionData);

        if (sessionData.status === 'completed') {
          alert('This session has been completed. Redirecting to receipt page...');
          useSessionStore.getState().clearSession();
          navigate('/');
          return;
        }

        if (prevOrdersRef.current.length > 0 && sessionData.orders) {
          sessionData.orders.forEach((newOrder: any) => {
            const oldOrder = prevOrdersRef.current.find((o: any) => o.id === newOrder.id);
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
        if (sessionData.orders) {
          prevOrdersRef.current = sessionData.orders;
        }
      } catch (err) {
        console.error('Error checking session status:', err);
      }
    };

    // Populate initial orders
    checkSessionStatus();

    const interval = setInterval(checkSessionStatus, 3000);
    return () => clearInterval(interval);
  }, [sessionCode, navigate]);

  // Fetch menu items
  const { data: response, isLoading } = useQuery({
    queryKey: ['menu', selectedCategory],
    queryFn: async () => {
      const res = await menuAPI.getItems(
        selectedCategory !== 'all' ? { category: selectedCategory } : undefined
      );
      return res.data;
    },
  });

  const menuItems: MenuItem[] = (response?.data || []).map((item: any) => ({
    ...item,
    price: Number(item.price),
    // Add premium features emulated dynamically for visually stunning rendering
    calories: item.calories || Math.floor(Math.random() * 200) + 200,
    is_veg: item.is_veg ?? (item.category !== 'non-veg' && !item.name.toLowerCase().includes('chicken') && !item.name.toLowerCase().includes('fish') && !item.name.toLowerCase().includes('meat')),
    rating: item.rating || Number((Math.random() * 0.5 + 4.4).toFixed(1)),
    reviews_count: item.reviews_count || Math.floor(Math.random() * 150) + 50,
    allergens: item.allergens || (item.category === 'dessert' ? ['dairy'] : item.name.toLowerCase().includes('paneer') ? ['dairy'] : ['gluten'])
  }));

  const categories = [
    { id: 'all', label: 'All', emoji: '🍽️' },
    { id: 'appetizer', label: 'Starters', emoji: '🥗' },
    { id: 'main_course', label: 'Mains', emoji: '🍲' },
    { id: 'bread', label: 'Breads', emoji: '🫓' },
    { id: 'rice', label: 'Rice', emoji: '🍚' },
    { id: 'dessert', label: 'Desserts', emoji: '🍰' },
    { id: 'beverage', label: 'Beverages', emoji: '🥤' }
  ];

  const popularCuisines = [
    { name: 'North Indian', image: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=150&q=80' },
    { name: 'Chinese', image: 'https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=150&q=80' },
    { name: 'South Indian', image: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=150&q=80' },
    { name: 'Italian', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=150&q=80' },
    { name: 'Continental', image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=150&q=80' }
  ];

  const filteredItems = menuItems.filter((item: MenuItem) => {
    const matchesSearch = searchQuery === '' || 
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());
      
    if (!matchesSearch) return false;

    if (selectedCuisine) {
      const nameLower = item.name.toLowerCase();
      const descLower = (item.description || '').toLowerCase();

      switch (selectedCuisine.toLowerCase()) {
        case 'north indian':
          return (
            nameLower.includes('paneer') ||
            nameLower.includes('tikka') ||
            nameLower.includes('butter chicken') ||
            nameLower.includes('dal') ||
            nameLower.includes('naan') ||
            nameLower.includes('roti') ||
            nameLower.includes('biryani') ||
            nameLower.includes('lassi') ||
            nameLower.includes('jamun') ||
            nameLower.includes('rasmalai') ||
            descLower.includes('indian') ||
            descLower.includes('tandoor') ||
            descLower.includes('lentils') ||
            descLower.includes('curry')
          );
        case 'south indian':
          return (
            nameLower.includes('dosa') ||
            nameLower.includes('idli') ||
            nameLower.includes('vada') ||
            nameLower.includes('sambar') ||
            nameLower.includes('coconut') ||
            nameLower.includes('uttapam') ||
            nameLower.includes('rasam') ||
            descLower.includes('south indian')
          );
        case 'chinese':
          return (
            nameLower.includes('noodle') ||
            nameLower.includes('manchurian') ||
            nameLower.includes('fried rice') ||
            nameLower.includes('spring roll') ||
            nameLower.includes('chinese') ||
            nameLower.includes('schezwan') ||
            nameLower.includes('chilli') ||
            nameLower.includes('dim sum') ||
            nameLower.includes('wonton') ||
            descLower.includes('chinese') ||
            descLower.includes('soy')
          );
        case 'italian':
          return (
            nameLower.includes('pizza') ||
            nameLower.includes('pasta') ||
            nameLower.includes('risotto') ||
            nameLower.includes('lasagna') ||
            nameLower.includes('spaghetti') ||
            nameLower.includes('macaroni') ||
            descLower.includes('italian') ||
            descLower.includes('parmesan') ||
            descLower.includes('pesto')
          );
        case 'continental':
          return (
            nameLower.includes('steak') ||
            nameLower.includes('salad') ||
            nameLower.includes('soup') ||
            nameLower.includes('burger') ||
            nameLower.includes('sandwich') ||
            nameLower.includes('fries') ||
            nameLower.includes('lime soda') ||
            nameLower.includes('pancake') ||
            nameLower.includes('toast') ||
            descLower.includes('continental') ||
            descLower.includes('sauce')
          );
        default:
          return true;
      }
    }

    return true;
  });

  const handleLikeToggle = (dishId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLikedDishes(prev => 
      prev.includes(dishId) ? prev.filter(id => id !== dishId) : [...prev, dishId]
    );
  };

  const handleOpenCustomizer = (item: MenuItem) => {
    setActiveCustomizingItem(item);
    setChefNote('');
    setAllergensNote('');
    setCustomizerQuantity(1);
    setIngredientsOpen(false);
  };

  const calculateCustomizerTotal = () => {
    if (!activeCustomizingItem) return 0;
    return activeCustomizingItem.price * customizerQuantity;
  };

  const handleAddCustomizedToCart = () => {
    if (!activeCustomizingItem) return;

    const lineTotal = activeCustomizingItem.price;
    const cleanNote = chefNote.trim();
    const cleanAllergen = allergensNote.trim();
    
    const newCartItem: CartItem = {
      id: `${activeCustomizingItem.id}-${cleanNote.replace(/\s+/g, '')}-${cleanAllergen.replace(/\s+/g, '')}`,
      menu_item_id: activeCustomizingItem.id,
      name: activeCustomizingItem.name,
      price: lineTotal,
      quantity: customizerQuantity,
      customization: {
        spice_level: 'medium',
        add_ons: [],
        portion_size: 'regular',
        chef_note: cleanNote,
        allergens_note: cleanAllergen,
        addons_price: 0
      }
    };

    addToCart(newCartItem);

    setActiveCustomizingItem(null);
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const placeOrderMutation = useMutation({
    mutationFn: async () => {
      const orderData = {
        session_id: sessionId,
        member_id: memberId,
        order_type: diningMode === 'take_away' ? 'takeaway' : 'dine_in',
        channel: diningMode === 'take_away' ? 'takeaway' : 'dine_in',
        is_session_order: true,
        items: cart.map((item) => ({
          menu_item_id: item.menu_item_id,
          item_name: item.name,
          quantity: item.quantity,
          unit_price: item.price,
          // Support pass customization variables to backend in order items JSONB
          notes: item.customization ? JSON.stringify({
            spice_level: item.customization.spice_level,
            add_ons: item.customization.add_ons,
            portion_size: item.customization.portion_size,
            chef_note: item.customization.chef_note,
            allergens_note: item.customization.allergens_note
          }) : undefined
        })),
      };

      const response = await api.post('/orders', orderData);
      return response.data;
    },
    onSuccess: () => {
      clearCart();
      setCartOpen(false);
      alert(diningMode === 'take_away' 
        ? 'Your takeaway order has been successfully placed! 🥡'
        : 'Your orders have been successfully sent to the kitchen! 🔥'
      );
      navigate(`/session/${sessionCode}`);
    },
    onError: (err: any) => {
      alert(err.response?.data?.error || `Failed to place ${diningMode === 'take_away' ? 'takeaway' : 'dine-in'} order. Please try again.`);
    },
  });

  const handlePlaceOrder = () => {
    if (cart.length === 0) return;
    placeOrderMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col justify-center items-center">
        <span className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#004D36]"></span>
        <span className="text-xs font-outfit text-gray-400 mt-2">Preparing fresh menu...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora pb-48 relative">
      {/* Background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[5%] right-[2%] w-[45%] h-[45%] rounded-full bg-[#004D36]/2 blur-[100px]" />
        <div className="absolute bottom-[20%] left-[2%] w-[45%] h-[45%] rounded-full bg-[#C5A880]/5 blur-[100px]" />
      </div>

      {/* Premium Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 py-4 shadow-premium">
        <div className="w-full max-w-md mx-auto flex items-center justify-between">
          <button
            onClick={() => navigate(`/session/${sessionCode}`)}
            className="flex items-center gap-1.5 text-[#004D36] font-outfit font-bold text-xs bg-[#004D36]/5 hover:bg-[#004D36]/10 px-3 py-2 rounded-xl transition-all btn-bouncy"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div className="text-center">
            <h1 className="font-outfit font-black text-base text-[#004D36] tracking-tight">Explore Our Menu</h1>
            <p className="text-[10px] text-gray-400 font-lora uppercase tracking-wider">
              {session?.assigned_waiter_name ? `Serving: ${session.assigned_waiter_name}` : `Session: ${sessionCode}`}
            </p>
          </div>
          <button
            onClick={handleRingBell}
            disabled={!session?.assigned_waiter_name || isRingingBell}
            className="flex items-center gap-1.5 text-rose-600 font-outfit font-bold text-xs bg-rose-50 hover:bg-rose-100 disabled:bg-gray-50 disabled:text-gray-400 px-3 py-2 rounded-xl transition-all btn-bouncy"
          >
            <Bell className={`w-4 h-4 ${isRingingBell ? 'animate-bounce' : ''}`} />
            {isRingingBell ? 'Calling...' : 'Call Staff'}
          </button>
        </div>
      </header>

      {/* Main Content Viewport */}
      <div className="relative z-10 w-full max-w-md mx-auto px-4 mt-5 space-y-6">
        
        {/* Search Bar */}
        <div className="flex gap-2.5">
          <div className="relative flex-grow shadow-premium rounded-2xl">
            <Search className="absolute left-4 top-3 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search for dishes, cuisines..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3.5 bg-white border border-gray-100 rounded-2xl text-xs placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#004D36]/10 focus:border-[#004D36] transition-all font-outfit"
            />
          </div>
          <button className="w-11 h-11 bg-white border border-gray-100 rounded-2xl flex items-center justify-center text-gray-500 shadow-premium active:scale-95 transition-all">
            <SlidersHorizontal className="w-4 h-4 text-[#C5A880]" />
          </button>
        </div>

        {/* Category Circular Ribbon Scroll */}
        <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none custom-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => {
                setSelectedCategory(cat.id);
                setSelectedCuisine(null);
              }}
              className={`flex-shrink-0 px-4 py-3 rounded-2xl border flex items-center gap-1.5 transition-all shadow-sm ${
                selectedCategory === cat.id
                  ? 'bg-[#004D36] border-[#004D36] text-white'
                  : 'bg-white border-gray-150 text-gray-600 hover:border-gray-300'
              }`}
            >
              <span className="text-base leading-none">{cat.emoji}</span>
              <span className="font-outfit font-bold text-xs tracking-tight">{cat.label}</span>
            </button>
          ))}
        </div>

        {selectedCuisine && (
          <div className="flex items-center gap-2 px-1 py-1 animate-fade-in">
            <span className="text-[10px] text-gray-400 font-lora">Selected Cuisine:</span>
            <div className="bg-[#004D36]/5 border border-[#004D36]/10 text-[#004D36] rounded-full px-3 py-1 text-[10px] font-outfit font-bold flex items-center gap-1.5 shadow-sm">
              <span>{selectedCuisine}</span>
              <button
                type="button"
                onClick={() => setSelectedCuisine(null)}
                className="w-4 h-4 rounded-full bg-[#004D36]/10 hover:bg-[#004D36]/20 text-[#004D36] flex items-center justify-center font-outfit text-[8px] font-black transition-all"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* Chef's Special Feature Banner (Slide 7, Pane 17) */}
        {selectedCategory === 'all' && searchQuery === '' && (
          <div className="relative rounded-[28px] overflow-hidden shadow-premium aspect-21/9 h-36 bg-[#004D36] flex items-center justify-between px-6 py-4">
            <div className="absolute inset-0 bg-cover bg-center opacity-30" style={{ backgroundImage: "url('https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=500&q=80')" }} />
            <div className="relative z-10 text-white space-y-1.5 max-w-[60%]">
              <span className="bg-[#C5A880] text-white px-2 py-0.5 rounded text-[8px] font-outfit font-bold uppercase tracking-wider inline-block">Chef's Special</span>
              <h3 className="font-outfit font-extrabold text-base leading-tight">Hyderabadi Biryani</h3>
              <p className="text-[9px] text-gray-200 line-clamp-2 leading-tight font-lora">Aromatic basmati rice cooked with premium spices & herbs.</p>
              <button 
                onClick={() => {
                  const biryaniItem = menuItems.find(i => i.name.toLowerCase().includes('biryani'));
                  if (biryaniItem) handleOpenCustomizer(biryaniItem);
                }}
                className="px-3.5 py-1.5 bg-[#FAF8F5] text-[#004D36] font-outfit font-bold text-[10px] rounded-lg shadow active:scale-95 transition-all btn-bouncy"
              >
                Try Now
              </button>
            </div>
            <div className="relative z-10 w-28 h-28 rounded-full overflow-hidden shadow-premium border-2 border-white/50">
              <img src="https://images.unsplash.com/photo-1633945274405-b6c8069047b0?auto=format&fit=crop&w=300&q=80" alt="Biryani Special" className="w-full h-full object-cover" />
            </div>
          </div>
        )}

        {/* Popular Cuisines (Slide 7, Pane 17) */}
        {selectedCategory === 'all' && searchQuery === '' && (
          <div className="space-y-2.5">
            <div className="flex justify-between items-center px-1">
              <h3 className="font-outfit font-extrabold text-sm text-[#004D36] tracking-tight">Popular Cuisines</h3>
              <button
                type="button"
                onClick={() => setSelectedCuisine(null)}
                className="text-[#C5A880] hover:text-[#B79A72] font-outfit font-bold text-[10px] uppercase transition-all"
              >
                View all
              </button>
            </div>
            <div className="flex gap-3.5 overflow-x-auto pb-2 scrollbar-none">
              {popularCuisines.map((cuisine, idx) => {
                const isSelected = selectedCuisine === cuisine.name;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setSelectedCuisine(null);
                      } else {
                        setSelectedCuisine(cuisine.name);
                      }
                    }}
                    className="flex-shrink-0 flex flex-col items-center space-y-1.5 focus:outline-none"
                  >
                    <div className={`w-14 h-14 rounded-full overflow-hidden shadow-premium transition-all active:scale-95 ${
                      isSelected
                        ? 'border-2 border-[#C5A880] scale-105 ring-2 ring-[#004D36]/10'
                        : 'border border-gray-100'
                    }`}>
                      <img src={cuisine.image} alt={cuisine.name} className="w-full h-full object-cover" />
                    </div>
                    <span className={`font-outfit text-[10px] ${
                      isSelected ? 'font-bold text-[#004D36]' : 'font-semibold text-gray-600'
                    }`}>
                      {cuisine.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Menu Items Grid */}
        <div className="space-y-3.5">
          <div className="flex justify-between items-center px-1">
            <h3 className="font-outfit font-extrabold text-sm text-[#004D36] tracking-tight">
              {selectedCategory === 'all' ? 'Best Rated Dishes' : categories.find(c => c.id === selectedCategory)?.label}
            </h3>
            <span className="text-[10px] text-gray-400 font-lora">Showing {filteredItems.length} options</span>
          </div>

          {filteredItems.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-[24px] border border-gray-150 p-6 shadow-sm">
              <span className="text-3xl">🍲</span>
              <h4 className="font-outfit font-bold text-[#004D36] mt-2">No dishes found</h4>
              <p className="text-xs text-gray-500 font-lora mt-1">Try tweaking your search term or select another category.</p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => item.is_available && handleOpenCustomizer(item)}
                  className={`bg-white border border-gray-200/60 rounded-[28px] p-4 flex gap-4 shadow-sm hover:border-[#004D36]/20 transition-all cursor-pointer group ${
                    !item.is_available ? 'opacity-55 cursor-not-allowed' : ''
                  }`}
                >
                  {/* Image mock box */}
                  <div className="w-24 h-24 rounded-2xl overflow-hidden bg-[#FAF8F5] relative flex-shrink-0 shadow-inner">
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300" />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#004D36]/10 to-[#C5A880]/15 flex items-center justify-center text-4xl">
                        🍛
                      </div>
                    )}
                    
                    {/* Bestseller Badge emulated */}
                    {item.rating && item.rating >= 4.7 && (
                      <div className="absolute top-1.5 left-1.5 bg-[#FAF8F5]/90 border border-gray-150/50 text-[#004D36] font-outfit font-black text-[7px] px-1.5 py-0.5 rounded shadow scale-90 tracking-wider uppercase">
                        Bestseller
                      </div>
                    )}
                  </div>

                  {/* Core details */}
                  <div className="flex-grow flex flex-col justify-between py-0.5">
                    <div className="space-y-1">
                      <div className="flex justify-between items-start">
                        <div className="flex items-center gap-1.5">
                          {/* Veg/Non-veg indicator box */}
                          <span className={`w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 p-0.5 ${item.is_veg ? 'border-green-600' : 'border-red-600'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${item.is_veg ? 'bg-green-600' : 'bg-red-600'}`} />
                          </span>
                          <h4 className="font-outfit font-extrabold text-sm text-[#004D36] leading-snug group-hover:text-[#0A6B4E] transition-all">{item.name}</h4>
                        </div>
                        
                        {/* Favorite button */}
                        <button
                          onClick={(e) => handleLikeToggle(item.id, e)}
                          className="text-gray-300 hover:text-red-500 transition-all p-0.5"
                        >
                          <Heart className={`w-5 h-5 ${likedDishes.includes(item.id) ? 'fill-red-500 text-red-500' : ''}`} />
                        </button>
                      </div>
                      
                      <p className="text-[10px] text-gray-500 line-clamp-2 leading-relaxed font-lora">{item.description || 'Rich ingredients cooked with authentic spices and chef specialties.'}</p>
                    </div>
 
                    <div className="flex justify-between items-end pt-1">
                      <div className="space-y-0.5">
                        <span className="font-outfit font-black text-sm text-[#004D36]">₹{item.price}</span>
                        <div className="flex items-center gap-1.5 text-[8px] text-gray-400">
                          <span className="flex items-center text-[#C5A880] font-bold">
                            <Star className="w-2.5 h-2.5 fill-[#C5A880] text-[#C5A880] mr-0.5" />
                            {item.rating}
                          </span>
                          <span>({item.reviews_count} Reviews)</span>
                          <span>•</span>
                          <span>{item.calories} kcal</span>
                        </div>
                      </div>
 
                      {/* Customize trigger button */}
                      <button
                        type="button"
                        disabled={!item.is_available}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (item.is_available) handleOpenCustomizer(item);
                        }}
                        className={`px-6 py-2.5 rounded-xl font-outfit font-black text-sm transition-all shadow-md active:scale-95 ${
                          item.is_available
                            ? 'bg-[#004D36] text-white border border-[#004D36] hover:bg-[#0A6B4E] hover:border-[#0A6B4E]'
                            : 'bg-gray-100 text-gray-400 border-none cursor-not-allowed'
                        }`}
                      >
                        {item.is_available ? 'Add' : 'Out'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        {/* Bottom Spacer to prevent overlap with floating cart bar */}
        <div className="h-20" />
      </div>

      {/* FLOATING CART SUMMARY STICKY BAR */}
      {cart.length > 0 && diningMode !== 'take_away' && (
        <div className="fixed bottom-0 left-0 right-0 z-30 px-4 pb-6 pt-4 bg-gradient-to-t from-[#FAF8F5] via-[#FAF8F5]/95 to-transparent">
          <div className="max-w-md mx-auto bg-[#004D36] border border-[#0A6B4E] rounded-[24px] p-4 flex items-center justify-between shadow-premium-hover animate-slide-up">
            <div 
              onClick={() => setCartOpen(true)}
              className="flex items-center gap-3 cursor-pointer group hover:opacity-90 transition-all text-left"
            >
              <div className="w-11 h-11 bg-white/10 rounded-xl flex items-center justify-center text-white relative group-hover:scale-105 transition-all shadow-inner">
                <ShoppingBag className="w-6 h-6" />
                <span className="absolute -top-1.5 -right-1.5 bg-[#C5A880] text-white w-5 h-5 rounded-full flex items-center justify-center font-outfit text-[10px] font-black shadow border border-[#004D36]">
                  {cartItemCount}
                </span>
              </div>
              <div className="text-white space-y-0.5">
                <span className="text-[9px] uppercase opacity-85 font-outfit font-black tracking-wider flex items-center gap-1">
                  <span>{cartItemCount} selected</span>
                  <span className="text-[#C5A880]">•</span>
                  <span className="underline decoration-[#C5A880] decoration-2 flex items-center gap-0.5">
                    View Cart 🛒
                  </span>
                </span>
                <h4 className="font-outfit font-black text-base leading-tight">₹{cartTotal.toFixed(2)}</h4>
              </div>
            </div>
            
            <button
              onClick={() => setCartOpen(true)}
              disabled={placeOrderMutation.isPending}
              className="px-6 py-3.5 bg-[#C5A880] hover:bg-[#B79A72] disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-outfit font-bold rounded-xl text-xs tracking-wider shadow-premium-gold transition-all btn-bouncy"
            >
              Review & Order
            </button>
          </div>
        </div>
      )}

      {/* FLOATING CART SUMMARY STICKY BAR FOR TAKEAWAY */}
      {cart.length > 0 && diningMode === 'take_away' && (
        <div className="fixed bottom-0 left-0 right-0 z-30 px-4 pb-6 pt-4 bg-gradient-to-t from-[#FAF8F5] via-[#FAF8F5]/95 to-transparent">
          <div className="max-w-md mx-auto bg-[#004D36] border border-[#0A6B4E] rounded-[24px] p-4 flex items-center justify-between shadow-premium-hover animate-slide-up">
            <div 
              onClick={() => navigate(`/session/${sessionCode}`)}
              className="flex items-center gap-3 cursor-pointer group hover:opacity-90 transition-all text-left"
            >
              <div className="w-11 h-11 bg-white/10 rounded-xl flex items-center justify-center text-white relative group-hover:scale-105 transition-all shadow-inner">
                <ShoppingBag className="w-6 h-6" />
                <span className="absolute -top-1.5 -right-1.5 bg-[#C5A880] text-white w-5 h-5 rounded-full flex items-center justify-center font-outfit text-[10px] font-black shadow border border-[#004D36]">
                  {cartItemCount}
                </span>
              </div>
              <div className="text-white space-y-0.5">
                <span className="text-[9px] uppercase opacity-85 font-outfit font-black tracking-wider flex items-center gap-1">
                  <span>{cartItemCount} selected</span>
                  <span className="text-[#C5A880]">•</span>
                  <span className="underline decoration-[#C5A880] decoration-2 flex items-center gap-0.5">
                    View Live Cart 🛒
                  </span>
                </span>
                <h4 className="font-outfit font-black text-base leading-tight">₹{cartTotal.toFixed(2)}</h4>
              </div>
            </div>
            
            <button
              onClick={() => navigate(`/session/${sessionCode}`)}
              className="px-6 py-3.5 bg-[#C5A880] hover:bg-[#B79A72] text-white font-outfit font-bold rounded-xl text-xs tracking-wider shadow-premium-gold transition-all btn-bouncy"
            >
              View Cart & Order
            </button>
          </div>
        </div>
      )}

      {/* INTERACTIVE OVERLAY CUSTOMIZATION BOTTOM DRAWER (Slide 4, Pane 7) */}
      {activeCustomizingItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs">
          
          {/* Backdrop tap to close */}
          <div className="absolute inset-0 z-10 cursor-pointer" onClick={() => setActiveCustomizingItem(null)} />
          
          {/* Drawer content frame */}
          <div className="relative z-20 w-full max-w-md bg-white rounded-t-[36px] shadow-2xl overflow-y-auto max-h-[85vh] transition-all duration-300 transform scale-100 flex flex-col justify-between">
            
            {/* Header / Top banner */}
            <div className="relative h-44 bg-[#004D36] flex items-end p-5 overflow-hidden flex-shrink-0">
              <div className="absolute inset-0 bg-cover bg-center opacity-30" style={{ backgroundImage: `url('https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=500&q=80')` }} />
              
              <button 
                onClick={() => setActiveCustomizingItem(null)}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-outfit font-black text-sm border border-white/10 active:scale-90 transition-all"
              >
                ✕
              </button>

              <div className="relative z-10 text-white space-y-1 w-[80%]">
                <span className="bg-[#C5A880] text-white px-2.5 py-0.5 rounded text-[8px] font-outfit font-bold uppercase tracking-wider inline-block">Bestseller</span>
                <h2 className="font-outfit font-black text-xl leading-tight">{activeCustomizingItem.name}</h2>
                <div className="flex items-center gap-2 text-[9px] text-gray-200">
                  <span className="flex items-center text-[#C5A880] font-bold">
                    <Star className="w-2.5 h-2.5 fill-[#C5A880] text-[#C5A880] mr-0.5" />
                    {activeCustomizingItem.rating}
                  </span>
                  <span>({activeCustomizingItem.reviews_count} Reviews)</span>
                  <span>•</span>
                  <span>{activeCustomizingItem.calories} kcal</span>
                </div>
              </div>
            </div>

            {/* Customizer Option Sets */}
            <div className="p-6 overflow-y-auto space-y-6 flex-grow custom-scrollbar">
              
              {/* Ingredients Accordion dropdown */}
              <div className="border border-gray-150 rounded-2xl overflow-hidden bg-[#FAF8F5]">
                <button
                  type="button"
                  onClick={() => setIngredientsOpen(!ingredientsOpen)}
                  className="w-full px-4 py-3 flex justify-between items-center text-xs font-outfit font-bold text-[#004D36]"
                >
                  <span className="flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-[#C5A880]" />
                    View Ingredients & Allergens
                  </span>
                  {ingredientsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {ingredientsOpen && (
                  <div className="px-4 pb-4 pt-1 space-y-2 text-[10px] text-gray-500 font-lora border-t border-gray-150 leading-relaxed animate-fade-in bg-white">
                    <p className="font-semibold text-gray-600">Primary Ingredients:</p>
                    <p>{activeCustomizingItem.description || 'Paneer, Tomato, Cashew paste, fresh cream, butter, traditional Indian spices.'}</p>
                    <div className="flex gap-1.5 flex-wrap pt-1.5">
                      <span className="bg-red-50 text-red-700 px-2 py-0.5 rounded text-[8px] font-outfit font-bold uppercase tracking-wide">Allergen: Dairy</span>
                      <span className="bg-green-50 text-green-700 px-2 py-0.5 rounded text-[8px] font-outfit font-bold uppercase tracking-wide">100% Organic</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Chef's Note / Special Instructions */}
              <div className="space-y-2.5 animate-fade-in">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-outfit font-bold text-[#004D36] uppercase tracking-wider">
                    Special Instructions
                  </label>
                  <span className="text-[9px] text-gray-400 font-outfit font-semibold uppercase">Optional</span>
                </div>
                <div className="relative">
                  <textarea
                    rows={3}
                    maxLength={200}
                    value={chefNote}
                    onChange={(e) => setChefNote(e.target.value)}
                    className="w-full px-4 py-3 bg-[#FAF8F5] border border-gray-150 rounded-2xl text-xs placeholder-gray-400 font-lora focus:outline-none focus:ring-2 focus:ring-[#004D36]/10 focus:border-[#004D36] transition-all resize-none shadow-inner"
                    placeholder="e.g. Make it spicy, less oil, extra cheese on top, no onions..."
                  />
                  <span className="absolute bottom-2.5 right-3 text-[8px] text-gray-400 font-outfit">{chefNote.length}/200</span>
                </div>
              </div>

              {/* Allergens & Special Care */}
              <div className="space-y-2.5 animate-fade-in">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-outfit font-bold text-[#DC2626] uppercase tracking-wider flex items-center gap-1">
                    <span>⚠️</span> Allergies & Dietary Restrictions
                  </label>
                  <span className="text-[9px] text-[#DC2626] font-outfit font-bold uppercase">Take Care</span>
                </div>
                <div className="relative">
                  <textarea
                    rows={2}
                    maxLength={150}
                    value={allergensNote}
                    onChange={(e) => setAllergensNote(e.target.value)}
                    className="w-full px-4 py-3 bg-red-50/10 border border-red-200/50 rounded-2xl text-xs placeholder-red-300 text-red-900 font-lora focus:outline-none focus:ring-2 focus:ring-red-500/10 focus:border-red-500 transition-all resize-none shadow-inner"
                    placeholder="e.g. Peanut allergy, gluten intolerant, no dairy..."
                  />
                  <span className="absolute bottom-2.5 right-3 text-[8px] text-red-400 font-outfit">{allergensNote.length}/150</span>
                </div>
              </div>

            </div>

            {/* Customizer Actions sum footer sticky */}
            <div className="p-6 border-t border-gray-100 flex items-center justify-between gap-5 bg-white flex-shrink-0">
              {/* Customizer Qty selectors */}
              <div className="flex items-center gap-3.5 bg-[#FAF8F5] border border-gray-150 rounded-xl px-3 py-1.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setCustomizerQuantity(q => Math.max(1, q - 1))}
                  className="w-6 h-6 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-[#004D36] active:scale-90 transition-all font-bold"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-outfit font-black text-sm text-[#004D36] min-w-[14px] text-center">{customizerQuantity}</span>
                <button
                  type="button"
                  onClick={() => setCustomizerQuantity(q => q + 1)}
                  className="w-6 h-6 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-[#004D36] active:scale-90 transition-all font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Add trigger with price summary */}
              <button
                type="button"
                onClick={handleAddCustomizedToCart}
                className="flex-grow h-12 bg-[#004D36] hover:bg-[#0A6B4E] text-white font-outfit font-black rounded-2xl shadow-premium hover:shadow-premium-hover transition-all text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 btn-bouncy active:scale-95"
              >
                <span>Add to Cart</span>
                <span>•</span>
                <span>₹{calculateCustomizerTotal().toFixed(2)}</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* GOURMET INTERACTIVE CART REVIEW DRAWER (Slide-up Panel) */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs">
          {/* Backdrop click to close */}
          <div className="absolute inset-0 z-10 cursor-pointer" onClick={() => setCartOpen(false)} />
          
          {/* Drawer content frame */}
          <div className="relative z-20 w-full max-w-md bg-white rounded-t-[36px] shadow-2xl overflow-hidden flex flex-col justify-between max-h-[80vh] animate-slide-up">
            
            {/* Header */}
            <div className="p-6 bg-[#004D36] text-white flex-shrink-0 flex items-center justify-between relative rounded-t-[36px]">
              <div className="text-left space-y-1">
                <h3 className="font-outfit font-black text-lg tracking-wide uppercase flex items-center gap-1.5">
                  <span>🛒</span>
                  Your Gourmet Cart
                </h3>
                <p className="text-xs opacity-75 font-lora">Review and adjust items before placing order.</p>
              </div>
              <button
                onClick={() => setCartOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center font-bold text-sm transition-all"
              >
                ✕
              </button>
            </div>

            {/* Scrollable list */}
            <div className="p-6 overflow-y-auto flex-grow bg-[#FAF8F5] space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-16 space-y-3">
                  <span className="text-5xl block animate-bounce">🛒</span>
                  <h4 className="font-outfit font-bold text-gray-700 text-sm">Your cart is empty</h4>
                  <p className="text-xs text-gray-400 font-lora">Go back and select some delicious items!</p>
                </div>
              ) : (
                cart.map((item) => (
                  <div 
                    key={item.id}
                    className="bg-white border border-gray-150 rounded-2xl p-4 shadow-sm text-left flex justify-between items-start gap-4"
                  >
                    <div className="space-y-1.5 flex-grow">
                      <h4 className="font-outfit font-black text-xs text-[#004D36] leading-tight">
                        {item.name}
                      </h4>
                      <p className="font-outfit font-bold text-[11px] text-[#C5A880]">
                        ₹{item.price.toFixed(2)}
                      </p>
                      
                      {/* Customized instructions inside cart */}
                      {item.customization && (item.customization.chef_note || item.customization.allergens_note) && (
                        <div className="space-y-1 pt-1 border-t border-gray-100/50 mt-1">
                          {item.customization.chef_note && (
                            <p className="text-[9px] text-orange-700 bg-orange-50 border border-orange-100 px-2 py-0.5 rounded-md font-lora">
                              📝 <strong>Note:</strong> "{item.customization.chef_note}"
                            </p>
                          )}
                          {item.customization.allergens_note && (
                            <p className="text-[9px] text-red-700 bg-red-50 border border-red-100 px-2 py-0.5 rounded-md font-outfit font-bold uppercase tracking-wider animate-pulse">
                              ⚠️ <strong>Allergy:</strong> {item.customization.allergens_note}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Quantity counter adjuster */}
                    <div className="flex items-center bg-[#FAF8F5] border border-gray-200 rounded-xl p-1.5 gap-2.5 flex-shrink-0 shadow-inner">
                      <button
                        onClick={() => handleUpdateCartQuantity(item.id, -1)}
                        className="w-6.5 h-6.5 bg-white hover:bg-red-50 border border-gray-200 text-gray-700 hover:text-red-600 rounded-lg flex items-center justify-center text-xs font-black transition-all btn-bouncy active:scale-95 shadow-sm"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      
                      <span className="font-outfit font-black text-xs text-[#004D36] min-w-[14px] text-center">
                        {item.quantity}
                      </span>
                      
                      <button
                        onClick={() => handleUpdateCartQuantity(item.id, 1)}
                        className="w-6.5 h-6.5 bg-white hover:bg-green-50 border border-gray-200 text-gray-700 hover:text-green-600 rounded-lg flex items-center justify-center text-xs font-black transition-all btn-bouncy active:scale-95 shadow-sm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Summary & Checkout */}
            <div className="p-6 bg-white border-t border-gray-100 flex-shrink-0 space-y-4 shadow-[0_-12px_24px_rgba(0,0,0,0.02)]">
              <div className="flex justify-between items-center">
                <span className="font-lora text-xs text-gray-500 font-semibold">Total Amount Due</span>
                <span className="font-outfit font-black text-lg text-[#004D36]">₹{cartTotal.toFixed(2)}</span>
              </div>
              
              <button
                onClick={handlePlaceOrder}
                disabled={cart.length === 0 || placeOrderMutation.isPending}
                className="w-full h-12 bg-[#C5A880] hover:bg-[#B79A72] disabled:bg-gray-400 disabled:cursor-not-allowed text-white font-outfit font-black rounded-2xl text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 shadow-premium-gold transition-all btn-bouncy active:scale-95"
              >
                {placeOrderMutation.isPending ? (
                  <>
                    <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                    Placing Order...
                  </>
                ) : (
                  <>
                    <span>Confirm & Place Order</span>
                    <span>•</span>
                    <span>₹{cartTotal.toFixed(2)}</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Live Status Toast Notifications Container */}
      <div className="fixed bottom-6 right-6 z-50 space-y-3 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="p-4 rounded-2xl border border-gray-150 shadow-2xl flex items-start gap-3.5 pointer-events-auto animate-slide-in backdrop-blur-md bg-white/95 transition-all duration-300 relative overflow-hidden"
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

    </div>
  );
}
