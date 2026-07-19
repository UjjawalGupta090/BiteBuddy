import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useSessionStore } from './sessionStore';
import { sessionAPI } from '../lib/api';

export interface CartItem {
  menu_item_id: string;
  name: string;
  price: number;
  quantity: number;
  special_instructions?: string;
  image_url?: string;
}

interface CartState {
  items: CartItem[];
  groupCarts: Record<string, CartItem[]>; // memberId -> items
  addItem: (item: CartItem) => void;
  removeItem: (menu_item_id: string) => void;
  updateQuantity: (menu_item_id: string, quantity: number) => void;
  updateInstructions: (menu_item_id: string, instructions: string) => void;
  clearCart: () => void;
  getTotalItems: () => number;
  getTotalPrice: () => number;
  updateGroupCarts: (carts: Record<string, CartItem[]>) => void;
  syncCart: () => void;
}

const syncCartWithServer = async (items: CartItem[]) => {
  const { sessionCode, memberId } = useSessionStore.getState();
  if (sessionCode && memberId) {
    try {
      await sessionAPI.updateMemberCart(sessionCode, memberId, items);
    } catch (err) {
      console.error('Failed to sync cart with server:', err);
    }
  }
};

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      groupCarts: {},
      addItem: (item) => {
        set((state) => {
          const existingItem = state.items.find((i) => i.menu_item_id === item.menu_item_id);
          let newItems;
          if (existingItem) {
            newItems = state.items.map((i) =>
              i.menu_item_id === item.menu_item_id
                ? { ...i, quantity: i.quantity + item.quantity }
                : i
            );
          } else {
            newItems = [...state.items, item];
          }
          syncCartWithServer(newItems);
          return { items: newItems };
        });
      },
      removeItem: (menu_item_id) => {
        set((state) => {
          const newItems = state.items.filter((i) => i.menu_item_id !== menu_item_id);
          syncCartWithServer(newItems);
          return { items: newItems };
        });
      },
      updateQuantity: (menu_item_id, quantity) => {
        set((state) => {
          const newItems = state.items.map((i) =>
            i.menu_item_id === menu_item_id ? { ...i, quantity } : i
          );
          syncCartWithServer(newItems);
          return { items: newItems };
        });
      },
      updateInstructions: (menu_item_id, instructions) => {
        set((state) => {
          const newItems = state.items.map((i) =>
            i.menu_item_id === menu_item_id ? { ...i, special_instructions: instructions } : i
          );
          syncCartWithServer(newItems);
          return { items: newItems };
        });
      },
      clearCart: () => {
        set({ items: [] });
        syncCartWithServer([]);
      },
      getTotalItems: () => get().items.reduce((sum, item) => sum + item.quantity, 0),
      getTotalPrice: () => get().items.reduce((sum, item) => sum + item.price * item.quantity, 0),
      updateGroupCarts: (groupCarts) => set({ groupCarts }),
      syncCart: () => syncCartWithServer(get().items),
    }),
    {
      name: 'cart-storage',
      partialize: (state) => ({ items: state.items }), // Only persist own local items
    }
  )
);

 
