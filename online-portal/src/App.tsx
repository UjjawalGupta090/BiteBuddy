import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import MenuPage from './pages/MenuPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import OrderPage from './pages/OrderPage';
import ReservationPage from './pages/ReservationPage';
import BanquetPage from './pages/BanquetPage';
import DashboardPage from './pages/DashboardPage';
import { useAuthStore } from './store/authStore';

// ProtectedRoute guard component
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const location = useLocation();
  
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Router>
      <Routes>
        {/* Main Application Routes inside Layout */}
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/menu" element={<MenuPage />} />
          
          <Route 
            path="/order" 
            element={
              <ProtectedRoute>
                <OrderPage />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/reserve" 
            element={
              <ProtectedRoute>
                <ReservationPage />
              </ProtectedRoute>
            } 
          />
          <Route path="/banquet" element={<BanquetPage />} />
          
          {/* Protected Customer Dashboard */}
          <Route 
            path="/dashboard" 
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            } 
          />
        </Route>

        {/* Authentication Pages (Standalone) */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Wildcard Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}
