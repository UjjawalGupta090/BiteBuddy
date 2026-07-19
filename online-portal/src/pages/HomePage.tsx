import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShoppingBag, Calendar, Award, Star, Truck, ShieldCheck, Heart } from 'lucide-react';

export default function HomePage() {
  const navigate = useNavigate();

  return (
    <div style={{ paddingBottom: '40px' }}>
      {/* Hero Welcome Banner */}
      <div className="glass-panel animate-fade-in hero-banner">
        {/* Background Image with Overlay */}
        <img 
          src="/assets/restaurant_interior.png" 
          alt="BiteBuddy Premium Dining" 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'brightness(0.35)',
            zIndex: 0
          }}
        />
        
        {/* Ambient glow highlight */}
        <div style={{
          position: 'absolute',
          top: '-50%',
          left: '-30%',
          width: '500px',
          height: '500px',
          background: 'radial-gradient(circle, rgba(197, 168, 128, 0.15) 0%, transparent 70%)',
          pointerEvents: 'none',
          zIndex: 1
        }}></div>

        <div style={{ position: 'relative', zIndex: 2 }}>
          <h1 className="hero-title">
            Culinary Excellence at Your Fingertips
          </h1>
          <p className="hero-subtitle">
            Order hot meals for home delivery, reserve standard tables, or rent our luxury Banquet Hall for large gatherings.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '15px' }}>
            <span className="badge badge-success" style={{ display: 'flex', gap: '5px', padding: '6px 14px', background: 'rgba(255, 255, 255, 0.15)', color: '#ffffff', border: '1px solid rgba(255, 255, 255, 0.3)' }}>
              <ShieldCheck size={14} /> Seeding & Safety Guaranteed
            </span>
            <span className="badge" style={{ 
              background: 'rgba(197, 168, 128, 0.25)', 
              color: '#C5A880', 
              border: '1px solid rgba(197, 168, 128, 0.5)',
              display: 'flex', gap: '5px', padding: '6px 14px'
            }}>
              <Award size={14} /> Banquet Hosting Active
            </span>
          </div>
        </div>
      </div>

      {/* Main Pathways */}
      <h2 style={{ 
        fontSize: '2rem', 
        marginBottom: '30px', 
        textAlign: 'center', 
        fontFamily: 'var(--font-display)' 
      }}>
        What are you looking for today?
      </h2>

      <div className="grid-responsive" style={{ gap: '30px', marginBottom: '60px' }}>
        
        {/* Card 1: Delivery */}
        <div className="glass-card animate-fade-in" style={{ 
          padding: '40px 30px', 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '4px',
            background: 'linear-gradient(to right, var(--primary), var(--accent))'
          }}></div>
          
          <div style={{ 
            background: 'rgba(0, 77, 54, 0.08)', 
            padding: '20px', 
            borderRadius: '50%', 
            color: 'var(--primary)',
            marginBottom: '24px'
          }}>
            <ShoppingBag size={36} />
          </div>

          <h3 style={{ fontSize: '1.5rem', marginBottom: '12px' }}>Order Online Delivery</h3>
          
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', flex: 1, marginBottom: '24px' }}>
            Browse our full chef-prepared menu, customize your order, and receive fresh food right to your doorstep.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', marginTop: 'auto' }}>
            <button 
              onClick={() => navigate('/order')} 
              className="btn btn-primary" 
              style={{ width: '100%', padding: '12px 0' }}
            >
              Order Online
            </button>
            <button 
              onClick={() => navigate('/menu')} 
              className="btn btn-secondary" 
              style={{ width: '100%', padding: '10px 0', fontSize: '0.85rem' }}
            >
              Explore Menu
            </button>
          </div>
        </div>

        {/* Card 2: Reservations */}
        <div className="glass-card animate-fade-in" style={{ 
          padding: '40px 30px', 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '4px',
            background: 'linear-gradient(to right, var(--accent), var(--primary))'
          }}></div>

          <div style={{ 
            background: 'rgba(197, 168, 128, 0.15)', 
            padding: '20px', 
            borderRadius: '50%', 
            color: 'var(--accent)',
            marginBottom: '24px'
          }}>
            <Calendar size={36} />
          </div>

          <h3 style={{ fontSize: '1.5rem', marginBottom: '12px' }}>Book a Table</h3>
          
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', flex: 1, marginBottom: '24px' }}>
            Guarantee your table for family gatherings or business lunches. Select occasion, size (1–19), and seating arrangements.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', marginTop: 'auto' }}>
            <button 
              onClick={() => navigate('/reserve')} 
              className="btn btn-primary" 
              style={{ width: '100%', padding: '12px 0' }}
            >
              Reserve Table
            </button>
            <button 
              onClick={() => navigate('/dashboard')} 
              className="btn btn-secondary" 
              style={{ width: '100%', padding: '10px 0', fontSize: '0.85rem' }}
            >
              My Reservations
            </button>
          </div>
        </div>

        {/* Card 3: Banquet Hall */}
        <div className="glass-card animate-fade-in" style={{ 
          padding: '40px 30px', 
          display: 'flex', 
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '4px',
            background: 'linear-gradient(to right, var(--primary), var(--accent))'
          }}></div>

          <div style={{ 
            background: 'rgba(0, 77, 54, 0.08)', 
            padding: '20px', 
            borderRadius: '50%', 
            color: 'var(--primary)',
            marginBottom: '24px'
          }}>
            <Award size={36} />
          </div>

          <h3 style={{ fontSize: '1.5rem', marginBottom: '12px' }}>Banquet Hall Booking</h3>
          
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', flex: 1, marginBottom: '24px' }}>
            Reserve our large hall for gatherings of 20–200 people. Select a Lunch or Dinner slot, customize catering menu, and specify requirements.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', width: '100%', marginTop: 'auto' }}>
            <button 
              onClick={() => navigate('/banquet')} 
              className="btn btn-primary" 
              style={{ width: '100%', padding: '12px 0' }}
            >
              Book Banquet Hall
            </button>
            <button 
              onClick={() => navigate('/dashboard')} 
              className="btn btn-secondary" 
              style={{ width: '100%', padding: '10px 0', fontSize: '0.85rem' }}
            >
              My Banquet Events
            </button>
          </div>
        </div>

      </div>

      {/* Restaurant Highlights / Selling Points */}
      <div style={{ marginTop: '80px', borderTop: '1px solid var(--border-glass)', paddingTop: '60px' }}>
        <h2 style={{ fontSize: '2rem', textAlign: 'center', marginBottom: '40px' }}>Why Dine With BiteBuddy?</h2>
        
        <div className="grid-responsive" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '30px' }}>
          <div style={{ display: 'flex', gap: '15px' }}>
            <div style={{ color: 'var(--primary)', flexShrink: 0 }}><Truck size={24} /></div>
            <div>
              <h4 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>Fast Delivery</h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Freshly prepared food delivered warm to your home within 45 minutes.</p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '15px' }}>
            <div style={{ color: 'var(--primary)', flexShrink: 0 }}><Star size={24} /></div>
            <div>
              <h4 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>Top Chef Selection</h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Menu compiled by Michelin-star chefs, featuring organic local ingredients.</p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '15px' }}>
            <div style={{ color: 'var(--primary)', flexShrink: 0 }}><Heart size={24} /></div>
            <div>
              <h4 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>Banquet Catering</h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Choose standard, premium or luxury preset menus for large scale gatherings.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
