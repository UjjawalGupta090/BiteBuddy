import React from 'react';
import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { 
  Utensils, 
  Calendar, 
  Award, 
  User, 
  LogOut, 
  LogIn, 
  ShoppingBag,
  TrendingUp
} from 'lucide-react';

export default function Layout() {
  const { isAuthenticated, user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const isActive = (path: string) => {
    return location.pathname === path ? 'active' : '';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      {/* Navigation Header */}
      <nav className="nav-bar">
        <div className="container nav-container">
          <Link to="/" className="logo">
            <Utensils size={28} style={{ color: 'var(--primary)' }} />
            <span>BiteBuddy <span style={{ fontSize: '0.9rem', fontWeight: '400', opacity: 0.8, letterSpacing: '0' }}>Online</span></span>
          </Link>

          <div className="nav-links">
            <Link to="/menu" className={`nav-link ${isActive('/menu')}`}>
              <Utensils size={18} />
              <span>Explore Menu</span>
            </Link>
            
            <Link to="/order" className={`nav-link ${isActive('/order')}`}>
              <ShoppingBag size={18} />
              <span>Order Delivery</span>
            </Link>
            
            <Link to="/reserve" className={`nav-link ${isActive('/reserve')}`}>
              <Calendar size={18} />
              <span>Book Table</span>
            </Link>

            <Link to="/banquet" className={`nav-link ${isActive('/banquet')}`}>
              <Award size={18} />
              <span>Banquet Hall</span>
            </Link>

            {isAuthenticated ? (
              <>
                <Link to="/dashboard" className={`nav-link ${isActive('/dashboard')}`} style={{ whiteSpace: 'nowrap' }}>
                  <User size={18} />
                  <span>{user?.full_name || 'My Portal'}</span>
                </Link>
                <button 
                  onClick={handleLogout} 
                  className="nav-link" 
                  style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  <LogOut size={18} />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <Link to="/login" className="btn btn-secondary" style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
                  <LogIn size={14} />
                  <span>Log In</span>
                </Link>
                <Link to="/register" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '0.85rem' }}>
                  <User size={14} />
                  <span>Sign Up</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Main Outlet Container */}
      <main style={{ flex: 1, padding: '40px 0' }}>
        <div className="container animate-fade-in">
          <Outlet />
        </div>
      </main>

      {/* Footer */}
      <footer style={{ 
        background: '#004D36', 
        borderTop: '1px solid rgba(255, 255, 255, 0.1)', 
        padding: '40px 0', 
        marginTop: '60px', 
        fontSize: '0.85rem', 
        color: 'rgba(255, 255, 255, 0.7)' 
      }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
          <div>
            <p style={{ fontWeight: '600', color: '#ffffff', marginBottom: '5px' }}>BiteBuddy Restaurant Group</p>
            <p>Premium reservations, banquet events, and home delivery.</p>
          </div>
          <div>
            <p style={{ color: 'rgba(255, 255, 255, 0.5)' }}>&copy; {new Date().getFullYear()} BiteBuddy. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
