import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface SessionMember {
  id: string;
  member_id: string;
  member_name: string;
  is_host: boolean;
  active_cart?: any[];
  joined_at?: string;
}

export interface CartItem {
  id: string;
  menu_item_id: string;
  name: string;
  price: number;
  quantity: number;
  customization?: {
    spice_level: 'mild' | 'medium' | 'hot' | 'extra_hot';
    add_ons: string[];
    portion_size: 'half' | 'regular' | 'large';
    chef_note: string;
    allergens_note?: string;
    addons_price: number;
  };
}

interface SessionState {
  sessionCode: string | null;
  sessionId: string | null;
  memberId: string | null;
  isHost: boolean;
  diningMode: 'dine_in' | 'take_away';
  members: SessionMember[];
  cart: CartItem[];
  setSession: (code: string, id: string, memberId: string, isHost: boolean, diningMode?: 'dine_in' | 'take_away') => void;
  setMembers: (members: SessionMember[]) => void;
  setCart: (cart: CartItem[]) => void;
  addToCart: (item: CartItem) => void;
  updateCartQuantity: (itemId: string, delta: number) => void;
  clearCart: () => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      sessionCode: null,
      sessionId: null,
      memberId: null,
      isHost: false,
      diningMode: 'dine_in',
      members: [],
      cart: [],
      setSession: (code, id, memberId, isHost, diningMode = 'dine_in') =>
        set({ sessionCode: code, sessionId: id, memberId, isHost, diningMode }),
      setMembers: (members) => set({ members }),
      setCart: (cart) => set({ cart }),
      addToCart: (item) => set((state) => {
        const existing = state.cart.find((i) => i.id === item.id);
        if (existing) {
          return {
            cart: state.cart.map((i) =>
              i.id === item.id ? { ...i, quantity: i.quantity + item.quantity } : i
            ),
          };
        }
        return { cart: [...state.cart, item] };
      }),
      updateCartQuantity: (itemId, delta) => set((state) => ({
        cart: state.cart
          .map((item) =>
            item.id === itemId ? { ...item, quantity: Math.max(0, item.quantity + delta) } : item
          )
          .filter((item) => item.quantity > 0),
      })),
      clearCart: () => set({ cart: [] }),
      clearSession: () =>
        set({ sessionCode: null, sessionId: null, memberId: null, isHost: false, diningMode: 'dine_in', members: [], cart: [] }),
    }),
    {
      name: 'session-storage',
    }
  )
);

