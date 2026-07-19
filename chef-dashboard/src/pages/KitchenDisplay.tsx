import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useAuthStore } from '../store/authStore';

interface OrderItem {
  id: string;
  menu_item_id: string;
  item_name?: string;
  quantity: number;
  special_instructions?: string;
  menu_item?: {
    name: string;
    category: string;
    preparation_time?: number;
  };
}

interface Order {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  ordered_at: string;
  session_id?: string;
  session_table_number?: number;
  session_code?: string;
  table?: {
    table_number: string;
  };
  customer?: {
    full_name: string;
  };
  items: OrderItem[];
  total_amount?: string | number;
  chef_note?: string;
  accepted_by_name?: string;
  prepared_by_name?: string;
  served_by_name?: string;
}

interface GroupedKitchenCard {
  id: string;
  session_id?: string;
  is_session: boolean;
  order_number: string;
  order_type: string;
  status: string;
  ordered_at: string;
  table_number?: string;
  customer_name?: string;
  raw_orders: Order[];
  items: {
    id: string;
    menu_item_id: string;
    item_name: string;
    quantity: number;
    special_instructions?: string;
    preparation_time?: number;
    ordered_at: string;
    order_number: string;
    is_addon: boolean;
  }[];
}

interface ParsedInstructions {
  chef_note: string;
  allergens_note: string;
}

const parseInstructions = (instr: string | undefined): ParsedInstructions => {
  const result: ParsedInstructions = { chef_note: '', allergens_note: '' };
  if (!instr) return result;
  const trimmed = instr.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      result.chef_note = parsed.chef_note || '';
      result.allergens_note = parsed.allergens_note || '';
      return result;
    } catch (e) {
      // not JSON or failed parsing
    }
  }
  result.chef_note = instr;
  return result;
};

const getAdjustedDate = (dateStr: string | undefined): Date => {
  if (!dateStr) return new Date();
  const date = new Date(dateStr);
  const elapsedMs = Date.now() - date.getTime();
  // If the calculated elapsed time is more than 3 hours, adjust for PostgreSQL timezone offset shift
  if (elapsedMs > 3 * 3600 * 1000) {
    const timezoneOffsetMs = date.getTimezoneOffset() * 60 * 1000;
    return new Date(date.getTime() - timezoneOffsetMs);
  }
  return date;
};

const api = axios.create({
  baseURL: '/api/v1',
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to handle token refresh and automatic logout on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const refreshToken = localStorage.getItem('refreshToken');
        const res = await axios.post('/api/v1/auth/staff/refresh', {
          refreshToken,
        });
        const { accessToken } = res.data.data;
        localStorage.setItem('accessToken', accessToken);
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        useAuthStore.getState().clearAuth();
        window.location.reload();
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

export default function KitchenDisplay() {
  const queryClient = useQueryClient();
  const logout = useAuthStore((state) => state.logout);
  const user = useAuthStore((state) => state.user);
  const [filter, setFilter] = useState<string>('active'); // active, all
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [previousOrderCount, setPreviousOrderCount] = useState(0);
  const [loadingCards, setLoadingCards] = useState<Record<string, boolean>>({});
  const [printedOrders, setPrintedOrders] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('kds_printed_orders');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });

  const markOrdersAsPrinted = (orderIds: string[]) => {
    setPrintedOrders(prev => {
      const updated = Array.from(new Set([...prev, ...orderIds]));
      localStorage.setItem('kds_printed_orders', JSON.stringify(updated));
      return updated;
    });
  };

  // Fetch raw orders
  const { data: response, isLoading } = useQuery({
    queryKey: ['kitchen-orders', filter],
    queryFn: async () => {
      const statuses = filter === 'active'
        ? 'received,confirmed,preparing'
        : undefined;
      const res = await api.get('/orders', {
        params: { status: statuses, limit: 50 }
      });
      return res.data;
    },
    refetchInterval: 10000, // Polling tableside modifications in real-time every 10 seconds
  });

  const rawOrders: Order[] = response?.data || [];

  // Group raw orders by table session
  const getGroupedCards = (ordersList: Order[]): GroupedKitchenCard[] => {
    const groupedMap: Record<string, GroupedKitchenCard> = {};
    const individualCards: GroupedKitchenCard[] = [];

    // Sort chronologically first so we can identify original vs add-ons
    const sortedOrders = [...ordersList].sort((a, b) => 
      new Date(a.ordered_at).getTime() - new Date(b.ordered_at).getTime()
    );

    sortedOrders.forEach((order) => {
      if (order.order_type === 'dine_in' && order.session_id) {
        const sessionId = order.session_id;

        if (!groupedMap[sessionId]) {
          groupedMap[sessionId] = {
            id: sessionId,
            session_id: sessionId,
            is_session: true,
            order_number: order.session_code || order.order_number,
            order_type: 'dine_in',
            status: order.status,
            ordered_at: order.ordered_at, // The earliest ordered time is the session start
            table_number: order.session_table_number ? String(order.session_table_number) : (order.table?.table_number || '01'),
            customer_name: order.customer?.full_name || 'Guest',
            raw_orders: [],
            items: []
          };
        }

        const group = groupedMap[sessionId];
        group.raw_orders.push(order);

        // Any order after the first is classified as an add-on
        const isAddon = group.raw_orders.length > 1;

        const mappedItems = (order.items || []).map((item) => ({
          id: item.id,
          menu_item_id: item.menu_item_id,
          item_name: item.menu_item?.name || item.item_name || 'Item',
          quantity: item.quantity,
          special_instructions: item.special_instructions || (item as any).chef_note,
          preparation_time: item.menu_item?.preparation_time || 15,
          ordered_at: order.ordered_at,
          order_number: order.order_number,
          is_addon: isAddon
        }));

        group.items.push(...mappedItems);
      } else {
        // Individual takeaway, delivery, or other standalone orders
        individualCards.push({
          id: order.id,
          is_session: false,
          order_number: order.order_number,
          order_type: order.order_type,
          status: order.status,
          ordered_at: order.ordered_at,
          table_number: order.table?.table_number,
          customer_name: order.customer?.full_name || 'Guest',
          raw_orders: [order],
          items: (order.items || []).map((item) => ({
            id: item.id,
            menu_item_id: item.menu_item_id,
            item_name: item.menu_item?.name || item.item_name || 'Item',
            quantity: item.quantity,
            special_instructions: item.special_instructions || (item as any).chef_note,
            preparation_time: item.menu_item?.preparation_time || 15,
            ordered_at: order.ordered_at,
            order_number: order.order_number,
            is_addon: false
          }))
        });
      }
    });

    const allCards = [...individualCards, ...Object.values(groupedMap)];

    // Sort so oldest active card is displayed first (FCFS order queue)
    allCards.sort((a, b) => new Date(a.ordered_at).getTime() - new Date(b.ordered_at).getTime());

    // Calculate aggregated status of grouped cards
    allCards.forEach((card) => {
      if (card.is_session) {
        const statuses = card.raw_orders.map(o => o.status);
        if (statuses.includes('received')) {
          card.status = 'received';
        } else if (statuses.includes('confirmed')) {
          card.status = 'confirmed';
        } else if (statuses.includes('preparing')) {
          card.status = 'preparing';
        } else if (statuses.includes('ready')) {
          card.status = 'ready';
        } else {
          card.status = 'served';
        }
      }
    });

    return allCards;
  };

  const groupedCards = getGroupedCards(rawOrders);

  // Sound triggers for incoming orders
  useEffect(() => {
    if (groupedCards.length > previousOrderCount && soundEnabled && previousOrderCount > 0) {
      const audio = new Audio('/notification.mp3');
      audio.play().catch(() => {
        // Ignore failure if sound permission is not granted
      });
    }
    setPreviousOrderCount(groupedCards.length);
  }, [groupedCards.length, soundEnabled, previousOrderCount]);

  // Auto-refresh KDS every 3 minutes to check how much order is delayed
  useEffect(() => {
    const interval = setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    }, 180000); // 3 minutes in milliseconds
    return () => clearInterval(interval);
  }, [queryClient]);

  const getDelayAlert = (orderedAt: string, status: string) => {
    if (status !== 'preparing' && status !== 'pending' && status !== 'confirmed' && status !== 'received') return null;
    const adjustedDate = getAdjustedDate(orderedAt);
    const elapsedMs = Date.now() - adjustedDate.getTime();
    const elapsedMins = Math.max(0, Math.floor(elapsedMs / 60000));
    
    if (elapsedMins >= 20) {
      return {
        level: 'critical',
        label: `🚨 Cooking Delayed (${elapsedMins}m)`,
        classes: 'bg-red-50 border border-red-200 text-red-700 animate-pulse font-bold'
      };
    }
    if (elapsedMins >= 10) {
      return {
        level: 'warning',
        label: `⚠️ Cooking Delayed (${elapsedMins}m)`,
        classes: 'bg-amber-50 border border-amber-200 text-amber-700 font-bold'
      };
    }
    return null;
  };

  const handlePrintSingleOrder = (card: GroupedKitchenCard, order: Order) => {
    const kotWindow = window.open('', '_blank');
    if (!kotWindow) return;
    
    const formatCurrency = (amount: number | string) => {
      const val = typeof amount === 'string' ? parseFloat(amount) : amount;
      return `₹${(val || 0).toFixed(2)}`;
    };

    const orderItems = card.items.filter(item => item.order_number === order.order_number);

    // Extract chef notes and allergens
    const allChefNotes: string[] = [];
    const allAllergens: string[] = [];
    
    const note = (order as any).chef_note || order.chef_note;
    if (note) {
      try {
        const parsed = JSON.parse(note);
        if (parsed.chef_note) allChefNotes.push(parsed.chef_note);
        if (parsed.allergens_note) allAllergens.push(parsed.allergens_note);
      } catch (e) {
        allChefNotes.push(note);
      }
    }

    orderItems.forEach(item => {
      const { chef_note, allergens_note } = parseInstructions(item.special_instructions);
      if (chef_note) allChefNotes.push(chef_note);
      if (allergens_note) allAllergens.push(allergens_note);
    });

    const uniqueChefNotes = Array.from(new Set(allChefNotes)).filter(Boolean);
    const uniqueAllergens = Array.from(new Set(allAllergens)).filter(Boolean);

    const isAddon = card.raw_orders.findIndex(o => o.id === order.id) > 0;

    kotWindow.document.write(`
      <html>
        <head>
          <title>KOT - #${order.order_number}</title>
          <style>
            body { font-family: 'Courier New', Courier, monospace; padding: 20px; color: #000; width: 300px; margin: 0 auto; }
            .header { text-align: center; border-bottom: 2px dashed #000; padding-bottom: 10px; margin-bottom: 10px; }
            .details { margin-bottom: 15px; font-size: 13px; line-height: 1.4; }
            .table-number { font-size: 22px; font-weight: bold; margin: 5px 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th { border-bottom: 1px solid #000; text-align: left; font-size: 12px; }
            td { padding: 6px 0; font-size: 13px; }
            .total { border-top: 1px dashed #000; padding-top: 10px; margin-top: 15px; text-align: right; font-weight: bold; font-size: 14px; }
            .allergy-box { border: 2px solid #cc0000; background-color: #ffe6e6; color: #cc0000; padding: 8px; font-weight: bold; margin-top: 12px; font-size: 12px; text-align: center; text-transform: uppercase; }
            .chef-notes-box { border: 1.5px dashed #333; padding: 8px; margin-top: 10px; font-size: 11px; }
            .footer { text-align: center; font-size: 11px; margin-top: 30px; border-top: 1px dashed #000; padding-top: 10px; }
            .badge { font-weight: bold; color: #fff; background-color: #000; padding: 2px 6px; font-size: 11px; text-transform: uppercase; border-radius: 2px; }
            .addon-badge { background-color: #cc0000; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          <div class="header">
            <h3>BITEBUDDY KITCHEN TICKET</h3>
            <div class="table-number">${parseInt(card.table_number || '0', 10) === 0 ? 'TAKEAWAY' : `TABLE ${card.table_number}`}</div>
            <div>Ticket: #${order.order_number.slice(-6)} <span class="badge ${isAddon ? 'addon-badge' : ''}">${isAddon ? 'Add-on' : 'Original'}</span></div>
            <div>Time: ${new Date(order.ordered_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <div class="details">
            <div><strong>Host:</strong> ${card.customer_name || 'Guest'}</div>
            <div><strong>Type:</strong> ${card.order_type.toUpperCase()}</div>
            <div><strong>Terminal:</strong> KITCHEN-KDS-01</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Item Description</th>
                <th style="text-align: right;">Qty</th>
              </tr>
            </thead>
            <tbody>
              ${orderItems.map(item => {
                const { chef_note, allergens_note } = parseInstructions(item.special_instructions);
                let notesHtml = '';
                if (chef_note) {
                  notesHtml += `<div style="font-size: 10px; color: #555; padding-left: 10px; margin-top: 2px;">└─ Chef Note: "${chef_note}"</div>`;
                }
                if (allergens_note) {
                  notesHtml += `<div style="font-size: 10px; color: #cc0000; font-weight: bold; padding-left: 10px; margin-top: 2px;">└─ ⚠️ ALLERGY: ${allergens_note.toUpperCase()}</div>`;
                }
                
                return `
                  <tr>
                    <td style="padding-bottom: 6px; vertical-align: top;">
                      <strong>${item.item_name}</strong>
                      ${notesHtml}
                    </td>
                    <td style="text-align: right; vertical-align: top;"><strong>${item.quantity}</strong></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
          
          ${uniqueAllergens.length > 0 ? `
            <div class="allergy-box">
              ⚠️ HIGH PRIORITY ALLERGY ALERT:<br/>
              <span style="font-size: 13px;">${uniqueAllergens.join(' | ').toUpperCase()}</span>
            </div>
          ` : ''}

          ${uniqueChefNotes.length > 0 ? `
            <div class="chef-notes-box">
              <strong>🍳 Special Requests & Demands:</strong><br/>
              ${uniqueChefNotes.join(' | ')}
            </div>
          ` : ''}

          <div class="total">
            Batch Value: ${formatCurrency(order.total_amount || 0)}
          </div>
          <div class="footer">
            BiteBuddy Operations CRM v1.0<br/>*** End of Kitchen Ticket ***
          </div>
        </body>
      </html>
    `);
    kotWindow.document.close();
    
    // Mark this order as printed
    markOrdersAsPrinted([order.id]);
  };

  const handlePrintKOT = (card: GroupedKitchenCard) => {
    const kotWindow = window.open('', '_blank');
    if (!kotWindow) return;
    
    const formatCurrency = (amount: number | string) => {
      const val = typeof amount === 'string' ? parseFloat(amount) : amount;
      return `₹${(val || 0).toFixed(2)}`;
    };

    const totalAmount = card.raw_orders.reduce((sum, o) => sum + parseFloat(String(o.total_amount || '0')), 0);

    // Extract all chef notes and allergens from order-level and item-level inputs
    const allChefNotes: string[] = [];
    const allAllergens: string[] = [];
    
    card.raw_orders.forEach(o => {
      const note = (o as any).chef_note || o.chef_note;
      if (note) {
        try {
          const parsed = JSON.parse(note);
          if (parsed.chef_note) allChefNotes.push(parsed.chef_note);
          if (parsed.allergens_note) allAllergens.push(parsed.allergens_note);
        } catch (e) {
          allChefNotes.push(note);
        }
      }
    });

    (card.items || []).forEach(item => {
      const { chef_note, allergens_note } = parseInstructions(item.special_instructions);
      if (chef_note) allChefNotes.push(chef_note);
      if (allergens_note) allAllergens.push(allergens_note);
    });

    const uniqueChefNotes = Array.from(new Set(allChefNotes)).filter(Boolean);
    const uniqueAllergens = Array.from(new Set(allAllergens)).filter(Boolean);

    kotWindow.document.write(`
      <html>
        <head>
          <title>KOT - #${card.order_number}</title>
          <style>
            body { font-family: 'Courier New', Courier, monospace; padding: 20px; color: #000; width: 300px; margin: 0 auto; }
            .header { text-align: center; border-bottom: 2px dashed #000; padding-bottom: 10px; margin-bottom: 10px; }
            .details { margin-bottom: 15px; font-size: 13px; line-height: 1.4; }
            .table-number { font-size: 22px; font-weight: bold; margin: 5px 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th { border-bottom: 1px solid #000; text-align: left; font-size: 12px; }
            td { padding: 6px 0; font-size: 13px; }
            .total { border-top: 1px dashed #000; padding-top: 10px; margin-top: 15px; text-align: right; font-weight: bold; font-size: 14px; }
            .allergy-box { border: 2px solid #cc0000; background-color: #ffe6e6; color: #cc0000; padding: 8px; font-weight: bold; margin-top: 12px; font-size: 12px; text-align: center; text-transform: uppercase; }
            .chef-notes-box { border: 1.5px dashed #333; padding: 8px; margin-top: 10px; font-size: 11px; }
            .footer { text-align: center; font-size: 11px; margin-top: 30px; border-top: 1px dashed #000; padding-top: 10px; }
            .batch-container { margin-top: 15px; border: 1px solid #333; padding: 8px; border-radius: 4px; }
            .batch-container.addon { border-color: #cc0000; background-color: #fff5f5; }
            .batch-header { font-size: 11px; font-weight: bold; display: flex; justify-content: space-between; border-bottom: 1px dashed #333; padding-bottom: 4px; margin-bottom: 6px; }
            .batch-header.addon { color: #cc0000; border-bottom-color: #cc0000; }
            .printed-warning { font-size: 9px; font-weight: bold; color: #666; background-color: #eee; padding: 1px 4px; border-radius: 2px; text-transform: uppercase; }
            .new-badge { font-size: 9px; font-weight: bold; color: #fff; background-color: #cc0000; padding: 1px 4px; border-radius: 2px; text-transform: uppercase; }
            .printed-item { color: #666; text-decoration: line-through; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          <div class="header">
            <h3>BITEBUDDY FULL KITCHEN TICKET</h3>
            <div class="table-number">${parseInt(card.table_number || '0', 10) === 0 ? 'TAKEAWAY' : `TABLE ${card.table_number}`}</div>
            <div>Session Code: ${card.order_number}</div>
            <div>Time Printed: ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <div class="details">
            <div><strong>Host:</strong> ${card.customer_name || 'Guest'}</div>
            <div><strong>Type:</strong> ${card.order_type.toUpperCase()}</div>
            <div><strong>Terminal:</strong> KITCHEN-KDS-01</div>
          </div>

          ${card.raw_orders.map((order, orderIndex) => {
            const orderItems = (card.items || []).filter(item => item.order_number === order.order_number);
            if (orderItems.length === 0) return '';

            const isAddon = orderIndex > 0;
            const isPreviouslyPrinted = printedOrders.includes(order.id);
            const orderTimeStr = new Date(order.ordered_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
            
            return `
              <div class="batch-container ${isAddon ? 'addon' : ''}">
                <div class="batch-header ${isAddon ? 'addon' : ''}">
                  <span>
                    ${isAddon ? '✨ ADD-ON' : '📦 ORIGINAL'} (#${order.order_number.slice(-6)})
                    ${isPreviouslyPrinted 
                      ? '<span class="printed-warning">⚠️ PREV. PRINTED</span>' 
                      : '<span class="new-badge">🔥 NEW</span>'}
                  </span>
                  <span>${orderTimeStr}</span>
                </div>
                <table style="width: 100%;">
                  <tbody>
                    ${orderItems.map(item => {
                      const { chef_note, allergens_note } = parseInstructions(item.special_instructions);
                      let notesHtml = '';
                      if (chef_note) {
                        notesHtml += `<div style="font-size: 10px; color: #555; padding-left: 10px; margin-top: 2px;">└─ Chef Note: "${chef_note}"</div>`;
                      }
                      if (allergens_note) {
                        notesHtml += `<div style="font-size: 10px; color: #cc0000; font-weight: bold; padding-left: 10px; margin-top: 2px;">└─ ⚠️ ALLERGY: ${allergens_note.toUpperCase()}</div>`;
                      }
                      
                      return `
                        <tr>
                          <td style="padding-bottom: 4px; vertical-align: top;">
                            <span class="${isPreviouslyPrinted ? 'printed-item' : ''}">
                              <strong>${item.item_name}</strong>
                            </span>
                            ${notesHtml}
                          </td>
                          <td style="text-align: right; vertical-align: top; width: 40px;">
                            <span class="${isPreviouslyPrinted ? 'printed-item' : ''}">
                              <strong>x${item.quantity}</strong>
                            </span>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `;
          }).join('')}
          
          ${uniqueAllergens.length > 0 ? `
            <div class="allergy-box">
              ⚠️ HIGH PRIORITY ALLERGY ALERT:<br/>
              <span style="font-size: 13px;">${uniqueAllergens.join(' | ').toUpperCase()}</span>
            </div>
          ` : ''}

          ${uniqueChefNotes.length > 0 ? `
            <div class="chef-notes-box">
              <strong>🍳 Special Requests & Demands:</strong><br/>
              ${uniqueChefNotes.join(' | ')}
            </div>
          ` : ''}

          <div class="total">
            Total Session Value: ${formatCurrency(totalAmount)}
          </div>
          <div class="footer">
            BiteBuddy CRM v1.0<br/>*** End of Kitchen Ticket ***
          </div>
        </body>
      </html>
    `);
    kotWindow.document.close();

    // Mark all orders in this card as printed
    markOrdersAsPrinted(card.raw_orders.map(o => o.id));
  };

  // Update status for all orders in the group
  const handleGroupStatusUpdate = async (card: GroupedKitchenCard, newStatus: string) => {
    setLoadingCards(prev => ({ ...prev, [card.id]: true }));
    try {
      await Promise.all(
        card.raw_orders
          .filter(o => o.status !== newStatus)
          .map(o => api.patch(`/orders/${o.id}/status`, { status: newStatus }))
      );
      queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] });
    } catch (err) {
      console.error('Error updating group status:', err);
      alert('Failed to update status for group orders.');
    } finally {
      setLoadingCards(prev => ({ ...prev, [card.id]: false }));
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      received: 'bg-purple-600',
      confirmed: 'bg-blue-600',
      preparing: 'bg-yellow-600',
      ready: 'bg-green-600',
      served: 'bg-gray-600',
    };
    return colors[status] || 'bg-gray-600';
  };

  const getOrderTypeIcon = (type: string) => {
    const icons: Record<string, string> = {
      dine_in: '🍽️',
      takeaway: '🥡',
      delivery: '🚚',
    };
    return icons[type] || '📦';
  };

  const getPriorityClass = (orderedAt: string) => {
    const minutes = (Date.now() - new Date(orderedAt).getTime()) / 1000 / 60;
    if (minutes > 25) return 'border-red-500 border-3 ring-2 ring-red-500/20';
    if (minutes > 15) return 'border-orange-400 border-2';
    return 'border-gray-200 border';
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-[#FAF8F5] space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#004D36] border-t-transparent"></div>
        <p className="font-outfit font-bold text-[#004D36] text-xs uppercase tracking-wider animate-pulse">
          Loading Kitchen KDS orders...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1C1C] font-lora p-6 pb-12">
      
      {/* KDS Control Header */}
      <div className="bg-white border border-gray-200 rounded-[32px] p-6 shadow-premium mb-6 animate-fade-in">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-1.5 text-left">
            <h1 className="text-3xl font-outfit font-black text-[#004D36] flex items-center gap-2">
              <span className="text-2xl">👨‍🍳</span>
              Kitchen Display System (KDS)
            </h1>
            <p className="text-gray-500 text-xs font-lora">
              Real-time tableside dining queues. Dynamic group ticket compilation.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-block bg-[#004D36]/5 px-3 py-1 rounded-full text-[10px] font-outfit font-bold text-[#004D36] uppercase tracking-wide">
                {groupedCards.length} Active Tickets
              </div>
              <div className="inline-block bg-blue-50 px-3 py-1 rounded-full text-[10px] font-outfit font-bold text-blue-800 uppercase tracking-wide">
                🔄 Auto-refresh: 3m active
              </div>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-3 w-full md:w-auto">
            {/* Sound Toggle */}
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`px-4 py-2.5 rounded-xl font-outfit font-bold text-xs transition flex items-center gap-1.5 shadow-sm ${
                soundEnabled
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-100 text-gray-500 border border-gray-200'
              }`}
            >
              {soundEnabled ? (
                <>
                  <span>🔊</span>
                  Sound On
                </>
              ) : (
                <>
                  <span>🔕</span>
                  Sound Off
                </>
              )}
            </button>

            {/* Filter Toggle */}
            <button
              onClick={() => setFilter(filter === 'active' ? 'all' : 'active')}
              className="px-4 py-2.5 bg-[#004D36] text-white rounded-xl font-outfit font-bold text-xs hover:bg-[#0A6B4E] transition shadow-sm flex items-center gap-1.5"
            >
              <span>📋</span>
              {filter === 'active' ? 'Show All History' : 'Show Active Queue'}
            </button>

            {/* Refresh Button */}
            <button
              onClick={() => queryClient.invalidateQueries({ queryKey: ['kitchen-orders'] })}
              className="px-4 py-2.5 bg-[#FAF8F5] border border-gray-200 text-[#004D36] font-outfit font-bold text-xs rounded-xl hover:bg-gray-50 transition shadow-sm flex items-center gap-1.5"
            >
              <span>🔄</span>
              Refresh
            </button>

            {/* Chef Info & Logout */}
            <div className="flex items-center gap-2 border-l border-gray-200 pl-3 ml-1">
              <span className="text-xs text-gray-500 font-outfit hidden lg:inline">
                Chef: <strong className="text-gray-800">{user?.full_name || 'Staff'}</strong>
              </span>
              <button
                onClick={() => logout()}
                className="px-4 py-2.5 bg-red-50 border border-red-200 text-red-700 font-outfit font-bold text-xs rounded-xl hover:bg-red-100 transition shadow-sm flex items-center gap-1.5"
              >
                <span>🚪</span>
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Grouped Tickets Grid */}
      {groupedCards.length === 0 ? (
        <div className="text-center py-24 bg-white border border-gray-200 rounded-[32px] shadow-sm space-y-4 animate-fade-in flex flex-col items-center">
          <div className="text-6xl animate-bounce">👨‍🍳</div>
          <div className="space-y-1">
            <h2 className="text-2xl font-outfit font-black text-[#004D36]">Kitchen is Clear!</h2>
            <p className="text-gray-400 text-xs font-lora">Waiting for new guest tableside orders to sync.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {groupedCards.map((card) => (
            <div
              key={card.id}
              className={`bg-white rounded-[30px] p-6 shadow-premium flex flex-col justify-between space-y-4 relative transition-all duration-300 ${getPriorityClass(
                card.ordered_at
              )} ${card.status === 'confirmed' ? 'ring-2 ring-blue-500/20' : ''}`}
            >
              <div className="space-y-3">
                {/* Card Ticket Header */}
                <div className="flex justify-between items-start">
                  <div className="text-left">
                    <div className="flex items-center space-x-1.5">
                      <span className="text-xl">{getOrderTypeIcon(card.order_type)}</span>
                      <h3 className="text-lg font-outfit font-black text-[#004D36]">
                        {card.is_session ? (parseInt(card.table_number || '0', 10) === 0 ? 'Takeaway' : `Table ${card.table_number}`) : `Order #${card.order_number}`}
                      </h3>
                    </div>
                    {card.is_session && (
                      <span className="text-[9px] text-[#C5A880] font-mono tracking-tight block">
                        Session: {card.order_number}
                      </span>
                    )}
                    <span className="text-[10px] text-gray-400 font-lora">
                      Guest: {card.customer_name}
                    </span>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-white font-outfit font-black text-[9px] uppercase tracking-wider shadow-sm ${getStatusColor(
                      card.status
                    )}`}
                  >
                    {card.status}
                  </span>
                </div>

                {/* Session Duration Timer */}
                <div className="text-[10px] text-gray-500 flex flex-wrap items-center gap-2 font-outfit text-left">
                  <div className="flex items-center gap-1">
                    <span>⏱️</span>
                    <span>Seated:</span>
                    <span className="font-bold text-[#004D36]">
                      {getAdjustedDate(card.ordered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                    </span>
                  </div>
                  <span className="text-gray-300">|</span>
                  <div className="flex items-center gap-1">
                    <span>Active:</span>
                    <span className="font-semibold text-gray-700">
                      {(() => {
                        const adjustedDate = getAdjustedDate(card.ordered_at);
                        const elapsedMs = Date.now() - adjustedDate.getTime();
                        const elapsedMins = Math.max(0, Math.floor(elapsedMs / 60000));
                        return `${elapsedMins}m ago`;
                      })()}
                    </span>
                  </div>
                </div>

                {/* Dynamic cooking delay warning */}
                {getDelayAlert(card.ordered_at, card.status) && (
                  <div className={`p-2 rounded-xl text-center text-[10px] ${getDelayAlert(card.ordered_at, card.status)?.classes}`}>
                    {getDelayAlert(card.ordered_at, card.status)?.label}
                  </div>
                )}

                {/* Grouped Dishes List */}
                <div className="space-y-3 pt-1">
                  {card.raw_orders.map((order, orderIndex) => {
                    const orderItems = card.items.filter(item => item.order_number === order.order_number);
                    if (orderItems.length === 0) return null;
                    const isAddon = orderIndex > 0;
                    const isPrinted = printedOrders.includes(order.id);
                    
                    return (
                      <div key={order.id} className={`border rounded-2xl p-3 text-left space-y-2 transition-all ${
                        isAddon 
                          ? 'border-amber-200 bg-amber-50/10' 
                          : 'border-gray-200 bg-gray-50/5'
                      }`}>
                        {/* Order Sub-header */}
                        <div className="flex justify-between items-center border-b border-gray-100 pb-1.5">
                          <span className="text-[10px] font-outfit font-extrabold uppercase tracking-wide text-gray-500 flex items-center gap-1">
                            {isAddon ? '✨ Add-on Batch' : '📦 Original Batch'}
                            <span className="font-mono text-[9px] text-gray-400">
                              (#{order.order_number.slice(-6)})
                            </span>
                          </span>
                          
                          <div className="flex items-center gap-1.5">
                            {/* Printed status badge */}
                            <span className={`text-[8px] font-outfit font-bold px-1.5 py-0.5 rounded-md ${
                              isPrinted 
                                ? 'bg-gray-100 text-gray-500 border border-gray-200' 
                                : 'bg-blue-50 text-blue-700 border border-blue-100 animate-pulse'
                            }`}>
                              {isPrinted ? '🖨️ Printed' : '🆕 New'}
                            </span>
                            
                            {/* Individual Print Button */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePrintSingleOrder(card, order);
                              }}
                              className="text-gray-400 hover:text-[#004D36] transition p-1 hover:bg-gray-100 rounded-md text-xs"
                              title="Print this batch only"
                            >
                              🖨️
                            </button>
                          </div>
                        </div>

                        {/* Items under this order */}
                        <div className="space-y-2">
                          {orderItems.map((item) => (
                            <div key={item.id} className="relative pl-2 border-l-2 border-[#C5A880]/30 space-y-1">
                              <div className="flex justify-between items-start pr-12">
                                <span className={`font-outfit font-bold text-xs ${isPrinted ? 'text-gray-400 line-through decoration-gray-300' : 'text-[#004D36]'}`}>
                                  {item.quantity}x {item.item_name}
                                </span>
                                <span className={`text-[9px] font-outfit font-bold block ${
                                  (() => {
                                    const adjustedDate = getAdjustedDate(item.ordered_at);
                                    const elapsedMs = Date.now() - adjustedDate.getTime();
                                    const elapsedMins = Math.floor(elapsedMs / 60000);
                                    const remainingMins = (item.preparation_time || 15) - elapsedMins;
                                    if (remainingMins < 0) return 'text-red-600 animate-pulse';
                                    if (remainingMins <= 5) return 'text-amber-600';
                                    return 'text-green-600';
                                  })()
                                }`}>
                                  ⏱️ {(() => {
                                    const adjustedDate = getAdjustedDate(item.ordered_at);
                                    const elapsedMs = Date.now() - adjustedDate.getTime();
                                    const elapsedMins = Math.floor(elapsedMs / 60000);
                                    const remainingMins = (item.preparation_time || 15) - elapsedMins;
                                    if (remainingMins > 0) return `${remainingMins}m left`;
                                    if (remainingMins === 0) return 'Due now';
                                    return `${Math.abs(remainingMins)}m overdue`;
                                  })()}
                                </span>
                              </div>

                              <span className="text-[8px] text-gray-400 font-lora block">
                                Ordered at: {getAdjustedDate(item.ordered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })} ({(() => {
                                  const adjustedDate = getAdjustedDate(item.ordered_at);
                                  const elapsedMs = Date.now() - adjustedDate.getTime();
                                  const elapsedMins = Math.max(0, Math.floor(elapsedMs / 60000));
                                  return `${elapsedMins}m ago`;
                                })()})
                              </span>

                              {item.special_instructions && (() => {
                                const { chef_note, allergens_note } = parseInstructions(item.special_instructions);
                                if (!chef_note && !allergens_note) return null;
                                return (
                                  <div className="space-y-1.5 mt-1.5">
                                    {chef_note && (
                                      <p className="text-[10px] text-orange-850 bg-orange-50/80 border border-orange-200/60 px-3 py-1.5 rounded-xl font-lora font-medium flex items-start gap-1.5 shadow-sm text-left">
                                        <span className="text-xs">📝</span>
                                        <span><strong>Chef Note:</strong> "{chef_note}"</span>
                                      </p>
                                    )}
                                    {allergens_note && (
                                      <p className="text-[10px] text-red-700 bg-red-50/90 border border-red-200/80 px-3 py-1.5 rounded-xl font-outfit font-black uppercase tracking-wide flex items-start gap-1.5 shadow-sm text-left animate-pulse">
                                        <span className="text-xs">⚠️</span>
                                        <span><strong>ALLERGY ALERT:</strong> {allergens_note}</span>
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          ))}
                        </div>

                        {(order.accepted_by_name || order.prepared_by_name || order.served_by_name) && (
                          <div className="pt-2 mt-2 border-t border-gray-100 flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-gray-500 font-outfit text-left">
                            {order.accepted_by_name && (
                              <span className="flex items-center gap-0.5">
                                <span>🤝</span>
                                <span>Accepted: <strong>{order.accepted_by_name}</strong></span>
                              </span>
                            )}
                            {order.prepared_by_name && (
                              <span className="flex items-center gap-0.5">
                                <span>👨‍🍳</span>
                                <span>Prepared: <strong>{order.prepared_by_name}</strong></span>
                              </span>
                            )}
                            {order.served_by_name && (
                              <span className="flex items-center gap-0.5">
                                <span>🍽️</span>
                                <span>Served: <strong>{order.served_by_name}</strong></span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <button
                  onClick={() => handlePrintKOT(card)}
                  className="w-full bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 py-2.5 rounded-xl font-outfit font-bold text-xs uppercase tracking-wider transition flex items-center justify-center gap-1.5 shadow-sm mb-1.5"
                >
                  <span>🖨️</span>
                  Print KOT
                </button>
                {card.status === 'received' && (
                  <button
                    disabled={loadingCards[card.id]}
                    onClick={() => handleGroupStatusUpdate(card, 'confirmed')}
                    className="w-full bg-purple-600 text-white py-3 rounded-xl font-outfit font-bold text-xs uppercase tracking-wider hover:bg-purple-700 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {loadingCards[card.id] ? (
                      <>
                        <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                        Confirming...
                      </>
                    ) : (
                      'Confirm Ticket'
                    )}
                  </button>
                )}
                {card.status === 'confirmed' && (
                  <button
                    disabled={loadingCards[card.id]}
                    onClick={() => handleGroupStatusUpdate(card, 'preparing')}
                    className="w-full bg-blue-600 text-white py-3 rounded-xl font-outfit font-bold text-xs uppercase tracking-wider hover:bg-blue-700 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {loadingCards[card.id] ? (
                      <>
                        <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                        Preparing...
                      </>
                    ) : (
                      'Start Preparing'
                    )}
                  </button>
                )}
                {card.status === 'preparing' && (
                  <button
                    disabled={loadingCards[card.id]}
                    onClick={() => handleGroupStatusUpdate(card, 'ready')}
                    className="w-full bg-yellow-600 text-white py-3 rounded-xl font-outfit font-bold text-xs uppercase tracking-wider hover:bg-yellow-700 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {loadingCards[card.id] ? (
                      <>
                        <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full" />
                        Readying...
                      </>
                    ) : (
                      'Mark as Ready'
                    )}
                  </button>
                )}
                {card.status === 'ready' && (
                  <button
                    disabled={loadingCards[card.id]}
                    onClick={() => handleGroupStatusUpdate(card, 'served')}
                    className="w-full bg-green-600 text-white py-3 rounded-xl font-outfit font-bold text-xs uppercase tracking-wider hover:bg-green-700 transition disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {loadingCards[card.id] ? (
                      <>
                        <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
                        Serving...
                      </>
                    ) : (
                      <>
                        <span>✓</span>
                        Mark as Served
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
