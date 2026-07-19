import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { menuAPI } from '../lib/api';
import { Search, ShoppingBag, Clock, ShieldCheck, Heart } from 'lucide-react';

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

export default function MenuPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<string[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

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

  // Filter menu items
  const filteredItems = items.filter((item) => {
    const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (item.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch && item.is_available;
  });

  return (
    <div style={{ paddingBottom: '40px' }}>
      
      {/* Page Header */}
      <div className="glass-panel animate-fade-in menu-hero">
        <h1 className="menu-title">
          Explore Our Culinary Creations
        </h1>
        <p className="menu-subtitle">
          Browse our freshly prepared menu items and customize your choices. Ready to dine? Click "Order Online" to start your cart.
        </p>
        <button 
          onClick={() => navigate('/order')} 
          className="btn btn-primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 24px', background: 'rgba(255, 255, 255, 0.15)', color: '#ffffff', border: '1px solid rgba(255, 255, 255, 0.3)' }}
        >
          <ShoppingBag size={16} />
          <span>Order Online Delivery</span>
        </button>
      </div>

      <div className="glass-panel" style={{ padding: '30px' }}>
        {/* Search & Category Filter Section */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '15px' }}>
          <h2 style={{ fontSize: '1.8rem', fontFamily: 'var(--font-display)' }}>Restaurant Menu</h2>
          
          {/* Search Input */}
          <div style={{ position: 'relative', width: '280px' }}>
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
          marginBottom: '30px',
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

        {/* Menu Items Grid */}
        {loading ? (
          <div className="flex-center" style={{ padding: '60px' }}>
            <div className="spinner"></div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
            No items found matching the selected filters.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '25px' }}>
            {filteredItems.map((item) => (
              <div key={item.id} className="glass-card" style={{ 
                padding: '24px 20px', 
                display: 'flex', 
                flexDirection: 'column',
                justifyContent: 'space-between',
                border: '1px solid var(--border-glass)'
              }}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                    <h4 style={{ fontSize: '1.15rem', fontWeight: '800', color: 'var(--primary)', margin: 0 }}>{item.name}</h4>
                    <span className="badge" style={{ fontSize: '0.7rem', padding: '3px 8px', background: 'rgba(0, 77, 54, 0.05)', border: '1px solid var(--border-glass)', textTransform: 'capitalize', color: 'var(--primary)', fontWeight: 'bold' }}>
                      {item.category.replace('_', ' ')}
                    </span>
                  </div>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: '1.5', marginBottom: '15px', flex: 1 }}>
                    {item.description || 'Delicious gourmet chef-prepared recipe.'}
                  </p>
                  {item.preparation_time && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '15px' }}>
                      <Clock size={12} style={{ color: 'var(--accent)' }} />
                      <span>Prep time: {item.preparation_time} mins</span>
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-glass)', paddingTop: '15px', marginTop: '10px' }}>
                  <span style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--primary)' }}>
                    ₹{Number(item.price).toFixed(2)}
                  </span>
                  <button 
                    onClick={() => navigate('/order')} 
                    className="btn btn-secondary"
                    style={{ padding: '6px 14px', fontSize: '0.8rem', borderRadius: 'var(--radius-sm)' }}
                  >
                    Order Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
