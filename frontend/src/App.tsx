import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from './store/authStore';

// Pages
import HomePage from './pages/HomePage';
import MenuPage from './pages/MenuPage';
import CartPage from './pages/CartPage';
import OrdersPage from './pages/OrdersPage';
import ReservationsPage from './pages/ReservationsPage';
import ProfilePage from './pages/ProfilePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ScanTablePage from './pages/ScanTablePage';
import JoinSessionPage from './pages/JoinSessionPage';
import SessionDashboardPage from './pages/SessionDashboardPage';
import LobbyPage from './pages/LobbyPage';
import WaitlistPage from './pages/WaitlistPage';
import DineInMenuPage from './pages/DineInMenuPage';
import DineInPaymentPage from './pages/DineInPaymentPage';
import OnlineCheckoutPage from './pages/OnlineCheckoutPage';
import OrderConfirmationPage from './pages/OrderConfirmationPage';
import ReviewPage from './pages/ReviewPage';

// Layout
import Layout from './components/Layout';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

import type { ReactNode } from 'react';

// Root route: redirects unauthenticated guests to customer lobby, and authenticated staff to dashboard
function RootRoute() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  return isAuthenticated ? <HomePage /> : <Navigate to="/lobby" replace />;
}

// StaffRoute: guards staff-only pages
interface StaffRouteProps {
  children: ReactNode;
}

function StaffRoute({ children }: StaffRouteProps) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isStaff = useAuthStore((state) => state.isStaff);

  if (!isAuthenticated || !isStaff) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <Routes>
          {/* ===================================
              DINE-IN GUEST ROUTES (No Login)
              Entry: Scan Entrance QR → /lobby
          =================================== */}
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/lobby/waitlist/:queueId" element={<WaitlistPage />} />
          <Route path="/scan/:tableNumber" element={<ScanTablePage />} />
          <Route path="/session/:sessionCode" element={<SessionDashboardPage />} />
          <Route path="/session/:sessionCode/join" element={<JoinSessionPage />} />
          <Route path="/session/:sessionCode/menu" element={<DineInMenuPage />} />
          <Route path="/session/:sessionCode/payment" element={<DineInPaymentPage />} />
          <Route path="/session/:sessionCode/review" element={<ReviewPage />} />
          <Route path="/review" element={<ReviewPage />} />

          {/* ===================================
              STAFF AUTH ROUTES
          =================================== */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* ===================================
              ONLINE PORTAL (Customers + Staff)
              Routes with Layout
          =================================== */}
          <Route element={<Layout />}>
            {/* Home - Smart Root Redirection */}
            <Route path="/" element={<RootRoute />} />
            
            {/* Public/Customer routes */}
            <Route path="/menu" element={<MenuPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/checkout" element={<OnlineCheckoutPage />} />
            <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            
            {/* Staff only routes */}
            <Route
              path="/reservations"
              element={
                <StaffRoute>
                  <ReservationsPage />
                </StaffRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <StaffRoute>
                  <ProfilePage />
                </StaffRoute>
              }
            />
          </Route>

          {/* Catch all: unauthenticated users go to lobby, authenticated go to home */}
          <Route path="*" element={<Navigate to="/lobby" replace />} />
        </Routes>
      </Router>
    </QueryClientProvider>
  );
}

export default App;

 
