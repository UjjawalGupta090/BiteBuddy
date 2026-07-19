import { useEffect } from 'react';
import { useSessionStore } from '../store/sessionStore';
import { useCartStore } from '../store/cartStore';
import { sessionAPI } from '../lib/api';

export default function SharedCart() {

  const { sessionCode, memberId, setMembers } = useSessionStore();
  const { items: myItems, groupCarts, updateGroupCarts, syncCart } = useCartStore();

  useEffect(() => {
    if (!sessionCode) return;

    // Trigger initial sync of own cart
    syncCart();

    const fetchSessionData = async () => {
      try {
        const response = await sessionAPI.getSession(sessionCode);
        const sessionData = response.data;
        
        // Update members list
        if (sessionData.members) {
          setMembers(sessionData.members);
        }

        // Build group carts mapping (excluding own cart)
        const carts: Record<string, any[]> = {};
        sessionData.members.forEach((m: any) => {
          if (m.member_id !== memberId && m.active_cart) {
            carts[m.member_name || m.member_id] = m.active_cart;
          }
        });
        updateGroupCarts(carts);
      } catch (err) {
        console.error('Failed to poll session carts:', err);
      }
    };

    fetchSessionData();
    const interval = setInterval(fetchSessionData, 3000);
    return () => clearInterval(interval);
  }, [sessionCode, memberId, updateGroupCarts, setMembers, syncCart]);

  if (!sessionCode) return null;

  // Calculate aggregates
  const myTotal = myItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  
  let groupTotal = 0;
  const groupCartList = Object.entries(groupCarts);
  groupCartList.forEach(([_, items]) => {
    items.forEach((item: any) => {
      groupTotal += parseFloat(item.price) * item.quantity;
    });
  });

  const grandTotal = myTotal + groupTotal;

  return (
    <div className="bg-slate-900/60 backdrop-blur-xl border border-white/10 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6">
      <div className="flex justify-between items-center pb-4 border-b border-white/10">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <span>👥</span> Shared Session Cart
          </h2>
          <p className="text-xs text-gray-400 mt-0.5">Real-time sync active (every 3s)</p>
        </div>
        <span className="bg-orange-500/10 border border-orange-500/20 text-orange-400 px-3 py-1 rounded-full text-xs font-bold font-mono">
          {sessionCode}
        </span>
      </div>

      <div className="space-y-6">
        {/* Your Cart */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-orange-400 uppercase tracking-wider flex items-center justify-between">
            <span>Your Cart (You)</span>
            <span className="text-white font-mono">₹{myTotal.toFixed(2)}</span>
          </h3>
          {myItems.length === 0 ? (
            <p className="text-sm text-gray-500 italic pl-4">Your cart is currently empty</p>
          ) : (
            <div className="space-y-2 pl-4 border-l-2 border-orange-500/30">
              {myItems.map((item) => (
                <div key={item.menu_item_id} className="flex justify-between text-sm">
                  <span className="text-gray-300">
                    {item.name} <span className="text-gray-500 font-medium">x{item.quantity}</span>
                  </span>
                  <span className="text-white font-mono">₹{(item.price * item.quantity).toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Group Diner Carts */}
        {groupCartList.length > 0 && (
          <div className="space-y-4 pt-4 border-t border-white/5">
            {groupCartList.map(([memberName, items]: [string, any]) => {
              if (items.length === 0) return null;
              const memberTotal = items.reduce((sum: number, item: any) => sum + item.price * item.quantity, 0);

              return (
                <div key={memberName} className="space-y-3">
                  <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider flex items-center justify-between">
                    <span>{memberName}'s Cart</span>
                    <span className="font-mono">₹{memberTotal.toFixed(2)}</span>
                  </h3>
                  <div className="space-y-2 pl-4 border-l-2 border-white/10">
                    {items.map((item: any) => (
                      <div key={item.menu_item_id} className="flex justify-between text-sm">
                        <span className="text-gray-400">
                          {item.name} <span className="text-gray-600 font-medium">x{item.quantity}</span>
                        </span>
                        <span className="text-gray-300 font-mono">₹{(item.price * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Grand Total Footer */}
        <div className="pt-6 border-t border-white/10 flex justify-between items-center">
          <div>
            <span className="text-xs text-gray-400 uppercase font-bold tracking-wider block">Grand Session Total</span>
            <span className="text-xs text-gray-500">Includes all active members' carts</span>
          </div>
          <span className="text-3xl font-black text-white font-mono bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent">
            ₹{grandTotal.toFixed(2)}
          </span>
        </div>
      </div>
    </div>
  );
}
