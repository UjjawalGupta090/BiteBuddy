import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
  mobile?: string;
  customer_number?: string;
  customer_tier?: string;
  created_at?: string;
}

type UserType = 'customer' | 'staff';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  userType: UserType | null;
  isAuthenticated: boolean;
  isCustomer: boolean;
  isStaff: boolean;
  setAuth: (user: User, accessToken: string, refreshToken: string, userType: UserType) => void;
  clearAuth: () => void;
  logout: () => void;
  updateUser: (user: Partial<User>) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      userType: null,
      isAuthenticated: false,
      isCustomer: false,
      isStaff: false,
      setAuth: (user, accessToken, refreshToken, userType) => {
        localStorage.setItem('accessToken', accessToken);
        localStorage.setItem('refreshToken', refreshToken);
        localStorage.setItem('userType', userType);
        set({
          user,
          accessToken,
          refreshToken,
          userType,
          isAuthenticated: true,
          isCustomer: userType === 'customer',
          isStaff: userType === 'staff',
        });
      },
      clearAuth: () => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('userType');
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          userType: null,
          isAuthenticated: false,
          isCustomer: false,
          isStaff: false,
        });
      },
      logout: () => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('userType');
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          userType: null,
          isAuthenticated: false,
          isCustomer: false,
          isStaff: false,
        });
      },
      updateUser: (userData) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...userData } : null,
        })),
    }),
    {
      name: 'portal-auth-storage',
    }
  )
);
