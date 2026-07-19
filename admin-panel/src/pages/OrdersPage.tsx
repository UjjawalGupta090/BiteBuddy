import { useState, useEffect } from 'react';
import { adminAPI } from '../lib/api';
import { 
  Filter, ShoppingBag, Clock, User, Users, ShieldAlert, 
  Printer, Percent, MessageSquare, AlertTriangle, RefreshCw, Award
} from 'lucide-react';

interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  customer_name: string;
  customer_mobile: string;
  order_type: string;
  total_amount: number;
  payment_status: string;
  status: string;
  created_at: string;
  items: OrderItem[];
  host_name?: string;
  host_phone?: string;
  party_size?: number;
  table_number?: number;
  ordered_by_member?: string;
  customer_tier?: string;
  customer_visit_count?: number;
  chef_note?: string;
  subtotal_amount?: number;
  discount_percent?: number;
  accepted_by_name?: string;
  prepared_by_name?: string;
  served_by_name?: string;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [, setTick] = useState(0);

  const fetchOrders = async (page = 1) => {
    setLoading(true);
    try {
      const response = await adminAPI.getAllOrders({
        status: statusFilter || undefined,
        channel: channelFilter || undefined,
        date: dateFilter || undefined,
        page,
        limit: 20,
      });
      setOrders(response.data.data || []);
      setTotalPages(response.data.pagination?.totalPages || 1);
      setCurrentPage(page);
    } catch (error) {
      console.error('Error fetching orders:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders(1);
    
    // Set up real-time polling every 5 seconds to sync with chef dashboard
    const interval = setInterval(() => {
      fetchOrders(currentPage);
    }, 5000);
    
    return () => clearInterval(interval);
  }, [statusFilter, channelFilter, dateFilter, currentPage]);

  // Tick timer every 30 seconds to update dynamic delay times
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // Explicit 3-minute auto-refresh to re-query database for cooking delays
  useEffect(() => {
    const interval = setInterval(() => {
      fetchOrders(currentPage);
    }, 180000); // 3 minutes in milliseconds
    return () => clearInterval(interval);
  }, [currentPage]);

  const handleStatusUpdate = async (orderId: string, newStatus: string, newPaymentStatus?: string) => {
    try {
      await adminAPI.updateOrderStatus(orderId, {
        status: newStatus,
        payment_status: newPaymentStatus,
      });
      alert(`Order status updated to ${newStatus} successfully!`);
      fetchOrders(currentPage);
      if (selectedOrder?.id === orderId) {
        setSelectedOrder({ 
          ...selectedOrder, 
          status: newStatus, 
          payment_status: newPaymentStatus || selectedOrder.payment_status 
        });
      }
    } catch (error) {
      alert('Failed to update order status');
    }
  };

  // Safe Decimal Formatting
  const formatCurrency = (amount: number | string | null | undefined) => {
    const val = typeof amount === 'string' ? parseFloat(amount) : amount;
    return `₹${(val || 0).toFixed(2)}`;
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getElapsedTime = (dateString: string) => {
    const elapsedMs = Date.now() - new Date(dateString).getTime();
    const elapsedMins = Math.floor(elapsedMs / 60000);
    if (elapsedMins < 1) return 'Just now';
    if (elapsedMins < 60) return `${elapsedMins}m ago`;
    const hours = Math.floor(elapsedMins / 60);
    const mins = elapsedMins % 60;
    return `${hours}h ${mins}m ago`;
  };

  const getDelayAlert = (order: Order) => {
    if (order.status !== 'preparing' && order.status !== 'pending' && order.status !== 'accepted' && order.status !== 'received' && order.status !== 'confirmed') return null;
    const elapsedMs = Date.now() - new Date(order.created_at).getTime();
    const elapsedMins = Math.floor(elapsedMs / 60000);
    
    if (elapsedMins >= 20) {
      return {
        level: 'critical',
        label: `🚨 Delay (${elapsedMins}m)`,
        classes: 'bg-red-50 border border-red-200 text-red-700 animate-pulse font-bold'
      };
    }
    if (elapsedMins >= 10) {
      return {
        level: 'warning',
        label: `⚠️ Delay (${elapsedMins}m)`,
        classes: 'bg-amber-50 border border-amber-200 text-amber-700 font-bold'
      };
    }
    return null;
  };

  const applyManagerDiscount = async (orderId: string) => {
    const order = orders.find(o => o.id === orderId);
    if (!order) return;

    if (order.discount_percent && Number(order.discount_percent) > 0) {
      if (!window.confirm(`A discount of ${Number(order.discount_percent)}% is already applied. Would you like to overwrite it?`)) {
        return;
      }
    }

    const pctInput = window.prompt(`Enter complimentary discount percentage (0 - 100) for Order #${order.order_number.slice(-6)}:`, '10');
    if (pctInput === null) return; // User cancelled prompt

    const pct = parseFloat(pctInput);
    if (isNaN(pct) || pct < 0 || pct > 100) {
      alert('Please enter a valid percentage between 0 and 100.');
      return;
    }

    try {
      await adminAPI.updateOrderStatus(orderId, {
        discount_percent: pct
      });
      alert(`🎉 Complimentary ${pct}% discount applied and saved successfully to this order!`);
      
      // Refresh the orders list to get the updated values
      fetchOrders(currentPage);
      
      // Update selected order details on screen immediately
      if (selectedOrder?.id === orderId) {
        const originalSubtotal = Number(order.subtotal_amount || order.total_amount || 0);
        const newTotal = originalSubtotal * (1 - pct / 100);
        setSelectedOrder({
          ...selectedOrder,
          discount_percent: pct,
          total_amount: newTotal
        });
      }
    } catch (err) {
      alert('Failed to save discount to order. Please try again.');
    }
  };

  const getDiscountedTotal = (order: Order) => {
    return typeof order.total_amount === 'string' ? parseFloat(order.total_amount) : order.total_amount;
  };

  const handlePrintKOT = (order: Order) => {
    const kotWindow = window.open('', '_blank');
    if (!kotWindow) return;
    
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
            .allergy { border: 1.5px solid #cc0000; color: #cc0000; padding: 6px; font-weight: bold; margin-top: 12px; font-size: 11px; text-align: center; text-transform: uppercase; }
            .footer { text-align: center; font-size: 11px; margin-top: 30px; border-top: 1px dashed #000; padding-top: 10px; }
          </style>
        </head>
        <body onload="window.print(); window.close();">
          <div class="header">
            <h3>BITEBUDDY KITCHEN TICKET</h3>
            <div class="table-number">${parseInt(String(order.table_number), 10) === 0 ? 'TAKEAWAY' : `TABLE ${order.table_number}`}</div>
            <div>Ticket: #${order.order_number.slice(-6)}</div>
            <div>Time: ${new Date(order.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
          <div class="details">
            <div><strong>Host:</strong> ${order.host_name || order.customer_name || 'Guest'}</div>
            <div><strong>Guest Count:</strong> ${order.party_size || 1} pax</div>
            <div><strong>Terminal:</strong> ADMIN-PORTAL-01</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Item Description</th>
                <th style="text-align: right;">Qty</th>
              </tr>
            </thead>
            <tbody>
              ${(order.items || []).map(item => `
                <tr>
                  <td>${item.item_name}</td>
                  <td style="text-align: right;"><strong>${item.quantity}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          ${order.chef_note ? `
            <div class="allergy">
              ⚠️ KITCHEN ALERT:<br/>"${order.chef_note}"
            </div>
          ` : ''}
          <div class="total">
            Total Value: ${formatCurrency(getDiscountedTotal(order))}
          </div>
          <div class="footer">
            BiteBuddy Operations CRM v1.0<br/>*** End of Kitchen Ticket ***
          </div>
        </body>
      </html>
    `);
    kotWindow.document.close();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
      case 'served':
        return 'bg-green-100 text-green-800 border border-green-200';
      case 'accepted':
      case 'confirmed':
        return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
      case 'preparing':
        return 'bg-blue-100 text-blue-800 border border-blue-200';
      case 'ready':
        return 'bg-purple-100 text-purple-800 border border-purple-200';
      case 'rejected':
        return 'bg-orange-100 text-orange-800 border border-orange-200';
      case 'cancelled':
        return 'bg-red-100 text-red-800 border border-red-200';
      case 'pending':
      case 'received':
        return 'bg-yellow-100 text-yellow-800 border border-yellow-200';
      default:
        return 'bg-gray-100 text-gray-800 border border-gray-200';
    }
  };

  const getPaymentStatusColor = (status: string) => {
    return status === 'paid' 
      ? 'bg-green-100 text-green-800 border border-green-200' 
      : 'bg-amber-100 text-amber-800 border border-amber-200';
  };

  const getCustomerSegmentBadge = (order: Order) => {
    const tier = order.customer_tier || 'Standard';
    const visits = Number(order.customer_visit_count || 0);

    if (tier === 'VIP' || visits >= 10) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
          <Award className="w-3 h-3" />
          VIP Diner
        </span>
      );
    }
    if (visits > 2) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-800 border border-blue-200">
          <RefreshCw className="w-3 h-3" />
          Frequent ({visits})
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-stone-100 text-stone-700 border border-stone-200">
        🆕 First Visit
      </span>
    );
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Premium Header */}
      <div className="bg-white rounded-[24px] border border-gray-200 p-6 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900 flex items-center gap-2">
            <ShoppingBag className="w-8 h-8 text-[#004D36]" />
            Operations Command Center
          </h1>
          <p className="text-gray-500 mt-1">Live restaurant table monitoring and orders fulfillment network</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-2 bg-blue-50 border border-blue-100 rounded-xl text-blue-800 text-xs font-bold shadow-sm">
            <span>🔄</span>
            <span>Auto-refresh: 3m active</span>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2.5 bg-green-50 border border-green-150 rounded-xl">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
            </span>
            <span className="text-sm font-semibold text-green-800 tracking-wide uppercase">Dine-In Server Live</span>
          </div>
        </div>
      </div>

      {/* Advanced Filters */}
      <div className="bg-white rounded-[24px] border border-gray-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
          <Filter className="w-5 h-5 text-gray-400" />
          <h3 className="font-bold text-gray-900">Search and Filter Channels</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Order Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#004D36]/20 focus:border-[#004D36] transition-all text-sm font-medium"
            >
              <option value="">All Active & Completed</option>
              <option value="received">Received (Awaiting Kitchen)</option>
              <option value="confirmed">Accepted (Confirmed)</option>
              <option value="preparing">Preparing in Kitchen</option>
              <option value="ready">Ready to Serve</option>
              <option value="served">Served</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Service Type</label>
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#004D36]/20 focus:border-[#004D36] transition-all text-sm font-medium"
            >
              <option value="">All Services</option>
              <option value="dine_in">Dine-In (Tableside)</option>
              <option value="takeaway">Takeaway</option>
              <option value="delivery">Delivery</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wider">Fulfillment Date</label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#004D36]/20 focus:border-[#004D36] transition-all text-sm font-medium"
            />
          </div>
        </div>
      </div>

      {loading && orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-4 bg-white rounded-[24px] border border-gray-200 shadow-sm">
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#004D36] border-t-transparent"></div>
          <p className="text-gray-500 font-semibold animate-pulse text-sm">Syncing tableside order channels...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* ORDERS SIDEBAR LIST */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                Orders List
                <span className="px-2.5 py-0.5 bg-gray-100 text-gray-700 rounded-full text-xs font-bold">
                  {orders.length}
                </span>
              </h2>
              {totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => fetchOrders(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="p-1.5 border border-gray-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 text-gray-600 transition-colors"
                  >
                    ←
                  </button>
                  <span className="text-xs text-gray-500 font-medium px-1">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    onClick={() => fetchOrders(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="p-1.5 border border-gray-200 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 text-gray-600 transition-colors"
                  >
                    →
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3 max-h-[750px] overflow-y-auto pr-1 custom-scrollbar">
              {orders.length === 0 ? (
                <div className="bg-white rounded-[20px] border border-gray-200 p-8 text-center text-gray-500">
                  No orders found matching filters.
                </div>
              ) : (
                orders.map((order) => {
                  const delay = getDelayAlert(order);
                  return (
                    <div
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      className={`bg-white rounded-[20px] border p-4 cursor-pointer transition-all duration-300 relative overflow-hidden flex flex-col justify-between hover:shadow-md ${
                        selectedOrder?.id === order.id 
                          ? 'border-[#004D36] ring-2 ring-[#004D36]/10 shadow-premium' 
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      {/* Left vertical visual marker */}
                      <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${
                        order.status === 'completed' || order.status === 'served' ? 'bg-green-500' :
                        order.status === 'preparing' ? 'bg-blue-500' :
                        order.status === 'ready' ? 'bg-purple-500' : 'bg-amber-500'
                      }`} />

                      <div className="pl-2 space-y-3">
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-gray-900 text-md">#{order.order_number.slice(-6)}</span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider ${
                                order.order_type === 'dine_in' || order.order_type === 'dine-in'
                                  ? 'bg-[#004D36]/10 text-[#004D36]'
                                  : order.order_type === 'delivery'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-amber-50 text-amber-700'
                              }`}>
                                {order.order_type === 'dine_in' || order.order_type === 'dine-in'
                                  ? (parseInt(String(order.table_number), 10) === 0 ? 'Takeaway' : `Table ${order.table_number || 'N/A'}`)
                                  : order.order_type === 'delivery'
                                    ? 'Delivery'
                                    : 'Takeaway'}
                              </span>
                            </div>
                            <div className="mt-2 space-y-0.5">
                              <p className="text-xs font-semibold text-gray-900 flex items-center gap-1">
                                <User className="w-3.5 h-3.5 text-[#C5A880]" />
                                Host: {order.host_name || order.customer_name || 'Guest'}
                              </p>
                              <p className="text-[10px] text-gray-400 font-mono">
                                Mobile: {order.host_phone || order.customer_mobile || 'N/A'}
                              </p>
                              {order.ordered_by_member && order.ordered_by_member !== order.host_name && (
                                <p className="text-[10px] text-gray-500 bg-gray-50 px-2 py-0.5 rounded inline-block">
                                  Ordered by: <strong className="text-gray-700">{order.ordered_by_member}</strong>
                                </p>
                              )}
                            </div>
                          </div>
                          
                          <div className="text-right flex flex-col items-end gap-1">
                            <span className="font-mono font-black text-gray-900 text-sm">
                              {formatCurrency(getDiscountedTotal(order))}
                            </span>
                            {order.discount_percent && Number(order.discount_percent) > 0 && (
                              <span className="text-[9px] text-red-600 bg-red-50 border border-red-200 px-1 py-0.2 rounded font-bold">
                                -{Number(order.discount_percent)}% COMP
                              </span>
                            )}
                            <span className={`inline-block px-2 py-0.5 text-[9px] font-bold uppercase rounded-md tracking-wider ${getPaymentStatusColor(order.payment_status)}`}>
                              {order.payment_status}
                            </span>
                          </div>
                        </div>

                        {/* Badges / Dynamic Alerts */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-gray-100">
                          {getCustomerSegmentBadge(order)}
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${getStatusColor(order.status)}`}>
                            {order.status}
                          </span>
                          {delay && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] ${delay.classes}`}>
                              {delay.label}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 justify-end pt-1">
                          <Clock className="w-3.5 h-3.5 text-gray-300" />
                          <span>{getElapsedTime(order.created_at)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* DETAILED OPERATIONS VIEW */}
          <div className="lg:col-span-7 lg:sticky lg:top-6 lg:self-start">
            {!selectedOrder ? (
              <div className="bg-white rounded-[24px] border border-gray-200 p-12 text-center shadow-sm space-y-4">
                <ShoppingBag className="w-16 h-16 text-gray-300 mx-auto" />
                <h3 className="text-xl font-bold text-gray-900">Select an Active Order</h3>
                <p className="text-gray-500 max-w-sm mx-auto text-sm">
                  Click on any table or takeaway card in the queue to manage kitchen status, print KOT tickets, or apply discounts.
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-[24px] border border-gray-200 overflow-hidden shadow-sm animate-fade-in">
                
                {/* Details Header Banner */}
                <div className="bg-gradient-to-r from-[#004D36] to-[#0A6B4E] p-6 text-white relative">
                  <div className="absolute top-4 right-4 bg-white/10 backdrop-blur-md px-3.5 py-1.5 rounded-xl border border-white/20 text-xs font-bold">
                    {selectedOrder.order_type.toUpperCase()} MODE
                  </div>
                  <h2 className="text-2xl font-bold font-outfit">Order #{selectedOrder.order_number}</h2>
                  <p className="text-[#C5A880] text-sm mt-1 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-white" />
                    Ordered {formatDateTime(selectedOrder.created_at)} ({getElapsedTime(selectedOrder.created_at)})
                  </p>
                </div>

                <div className="p-6 space-y-6">

                  {/* Dynamic Alert for delayed order */}
                  {getDelayAlert(selectedOrder) && (
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3 animate-pulse">
                      <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-bold text-xs text-amber-800 uppercase tracking-wider">Kitchen Alert: Cooking Delayed</h4>
                        <p className="text-[10px] text-amber-700 font-lora leading-relaxed mt-0.5">
                          This order has been in queue for {Math.floor((Date.now() - new Date(selectedOrder.created_at).getTime())/60000)} minutes. Check with the kitchen immediately to expedite service.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Customer / Host Information Card */}
                  <div>
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Host & Seating Details</h3>
                    <div className="bg-gray-50 border border-gray-150 rounded-2xl p-4 grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-[10px] text-gray-400 block uppercase">Table Host</span>
                        <strong className="text-gray-800 text-sm flex items-center gap-1">
                          <User className="w-4 h-4 text-[#C5A880]" />
                          {selectedOrder.host_name || selectedOrder.customer_name || 'Guest'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block uppercase">Contact Number</span>
                        <strong className="text-gray-800 text-sm font-mono block">
                          {selectedOrder.host_phone || selectedOrder.customer_mobile || 'N/A'}
                        </strong>
                      </div>
                      <div className="pt-2.5 border-t border-gray-200/60">
                        <span className="text-[10px] text-gray-400 block uppercase">Party Seating</span>
                        <strong className="text-gray-800 text-sm flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-blue-500" />
                          {selectedOrder.party_size || 1} Guests
                        </strong>
                      </div>
                      <div className="pt-2.5 border-t border-gray-200/60">
                        <span className="text-[10px] text-gray-400 block uppercase">Active Table / Type</span>
                        <strong className="text-gray-800 text-sm flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-green-500" />
                          {parseInt(String(selectedOrder.table_number), 10) === 0
                            ? 'Takeaway'
                            : selectedOrder.order_type === 'delivery'
                              ? 'Delivery'
                              : `Table ${selectedOrder.table_number || 'Takeaway'}`}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Special Allergy Crimson banner */}
                  {selectedOrder.chef_note && (
                    <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3">
                      <ShieldAlert className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                      <div>
                        <h4 className="font-bold text-xs text-red-800 uppercase tracking-wider">⚠️ Critical Allergy/Dietary Note</h4>
                        <p className="text-[11px] text-red-700 font-bold leading-relaxed mt-0.5 font-mono">
                          "{selectedOrder.chef_note}"
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Staff Tracking Section */}
                  {(selectedOrder.accepted_by_name || selectedOrder.prepared_by_name || selectedOrder.served_by_name) && (
                    <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl space-y-2.5">
                      <h4 className="font-bold text-xs text-gray-500 uppercase tracking-wider flex items-center gap-1.5 font-outfit">
                        🕵️‍♂️ Staff Tracking
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                        {selectedOrder.accepted_by_name && (
                          <div className="bg-white p-2.5 rounded-xl border border-gray-100 text-left">
                            <span className="text-[10px] text-gray-400 block uppercase font-outfit">Accepted By</span>
                            <strong className="text-gray-800 text-xs font-bold block truncate mt-0.5">
                              🤝 {selectedOrder.accepted_by_name}
                            </strong>
                          </div>
                        )}
                        {selectedOrder.prepared_by_name && (
                          <div className="bg-white p-2.5 rounded-xl border border-gray-100 text-left">
                            <span className="text-[10px] text-gray-400 block uppercase font-outfit">Prepared By</span>
                            <strong className="text-gray-800 text-xs font-bold block truncate mt-0.5">
                              👨‍🍳 {selectedOrder.prepared_by_name}
                            </strong>
                          </div>
                        )}
                        {selectedOrder.served_by_name && (
                          <div className="bg-white p-2.5 rounded-xl border border-gray-100 text-left">
                            <span className="text-[10px] text-gray-400 block uppercase font-outfit">Served By</span>
                            <strong className="text-gray-800 text-xs font-bold block truncate mt-0.5">
                              🍽️ {selectedOrder.served_by_name}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Order Items Table list */}
                  <div>
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                      Order Cart ({selectedOrder.items?.length || 0} items)
                      {selectedOrder.ordered_by_member && (
                        <span className="normal-case text-gray-500 font-medium ml-2">
                          (Submitted by: <strong className="text-[#004D36]">{selectedOrder.ordered_by_member}</strong>)
                        </span>
                      )}
                    </h3>
                    <div className="space-y-2">
                      {selectedOrder.items?.map((item) => (
                        <div key={item.id} className="flex justify-between items-center p-3.5 bg-gray-50 border border-gray-150 rounded-xl hover:border-gray-200 transition-all">
                          <div>
                            <p className="font-semibold text-gray-800 text-xs">{item.item_name}</p>
                            <p className="text-[10px] text-gray-400 font-medium">
                              {item.quantity} × {formatCurrency(item.unit_price)}
                            </p>
                          </div>
                          <p className="font-bold text-gray-800 text-xs">{formatCurrency(item.line_total)}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Totals Box with Discount details */}
                  <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between text-xs text-gray-500 font-medium">
                      <span>Subtotal amount</span>
                      <span>{formatCurrency(Number(selectedOrder.subtotal_amount || selectedOrder.total_amount || 0))}</span>
                    </div>
                    {selectedOrder.discount_percent && Number(selectedOrder.discount_percent) > 0 ? (
                      <div className="flex justify-between text-xs text-red-600 font-bold">
                        <span>Comp Discount ({Number(selectedOrder.discount_percent)}%):</span>
                        <span>-{formatCurrency(Number(selectedOrder.subtotal_amount || selectedOrder.total_amount || 0) * Number(selectedOrder.discount_percent) / 100)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between items-center pt-2 border-t border-gray-200">
                      <span className="font-bold text-gray-700">Total Bill Value</span>
                      <span className="text-2xl font-black text-[#004D36] font-mono">
                        {formatCurrency(Number(selectedOrder.total_amount || 0))}
                      </span>
                    </div>
                  </div>

                  {/* Waitstaff Action operations center */}
                  <div>
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Waitstaff Operations Control</h3>
                    <div className="grid grid-cols-3 gap-3">
                      <button
                        onClick={() => handlePrintKOT(selectedOrder)}
                        className="py-3 px-4 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 active:scale-95 transition-all text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Printer className="w-4 h-4 text-gray-500" />
                        Print KOT
                      </button>
                      <button
                        onClick={() => applyManagerDiscount(selectedOrder.id)}
                        className="py-3 px-4 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 active:scale-95 transition-all text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <Percent className="w-4 h-4 text-red-500" />
                        {selectedOrder.discount_percent && Number(selectedOrder.discount_percent) > 0 
                          ? `Modify Disc (${Number(selectedOrder.discount_percent)}%)` 
                          : 'Apply Discount'}
                      </button>
                      
                      {selectedOrder.host_phone && selectedOrder.host_phone !== 'N/A' ? (
                        <a
                          href={`https://wa.me/${selectedOrder.host_phone.replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="py-3 px-4 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 active:scale-95 transition-all text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <MessageSquare className="w-4 h-4 text-green-500" />
                          WhatsApp Host
                        </a>
                      ) : (
                        <button
                          disabled
                          className="py-3 px-4 bg-gray-50 border border-gray-200 text-gray-400 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                        >
                          <MessageSquare className="w-4 h-4" />
                          No Mobile
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Status Management Override */}
                  <div className="pt-4 border-t border-gray-100">
                    <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">State Override Fullfillment</h3>
                    <p className="text-[10px] text-gray-400 mb-3 leading-tight">
                      For restaurant manager emergency use only. General order status transitions are handled live by the kitchen display terminal.
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      <button
                        onClick={() => handleStatusUpdate(selectedOrder.id, 'confirmed')}
                        disabled={selectedOrder.status === 'confirmed' || selectedOrder.status === 'accepted' || selectedOrder.status === 'preparing' || selectedOrder.status === 'ready' || selectedOrder.status === 'completed' || selectedOrder.status === 'served'}
                        className="py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                      >
                        Accept Order
                      </button>
                      <button
                        onClick={() => handleStatusUpdate(selectedOrder.id, 'preparing')}
                        disabled={selectedOrder.status === 'preparing' || selectedOrder.status === 'ready' || selectedOrder.status === 'completed' || selectedOrder.status === 'served'}
                        className="py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                      >
                        Start Preparing
                      </button>
                      <button
                        onClick={() => handleStatusUpdate(selectedOrder.id, 'ready')}
                        disabled={selectedOrder.status === 'ready' || selectedOrder.status === 'completed' || selectedOrder.status === 'served'}
                        className="py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                      >
                        Food Ready
                      </button>
                      <button
                        onClick={() => handleStatusUpdate(selectedOrder.id, 'completed', 'paid')}
                        disabled={selectedOrder.status === 'completed' || selectedOrder.status === 'served'}
                        className="py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                      >
                        Serve & Pay
                      </button>
                      <button
                        onClick={() => handleStatusUpdate(selectedOrder.id, 'rejected')}
                        disabled={selectedOrder.status === 'rejected' || selectedOrder.status === 'cancelled' || selectedOrder.status === 'completed' || selectedOrder.status === 'served'}
                        className="py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                      >
                        Reject Order
                      </button>
                      <button
                        onClick={() => handleStatusUpdate(selectedOrder.id, 'cancelled')}
                        disabled={selectedOrder.status === 'cancelled' || selectedOrder.status === 'completed' || selectedOrder.status === 'served'}
                        className="py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                      >
                        Cancel Order
                      </button>
                    </div>
                  </div>

                </div>
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
}