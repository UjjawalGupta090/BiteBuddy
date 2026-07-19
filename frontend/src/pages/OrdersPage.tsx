import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { orderAPI } from '../lib/api';
import { format } from 'date-fns';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import GetHelpModal from '../components/GetHelpModal';

interface OrderItem {
  menu_item_id: string;
  quantity: number;
  unit_price: number;
  menu_item?: {
    name: string;
  };
}

interface Order {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  total_amount: number;
  ordered_at: string;
  items: OrderItem[];
}

export default function OrdersPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [selectedHelpOrder, setSelectedHelpOrder] = useState<Order | null>(null);

  // Redirect if not logged in
  if (!user) {
    navigate('/login?redirect=/orders');
    return null;
  }

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['orders'],
    queryFn: async () => {
      const res = await orderAPI.getOrders();
      return res.data;
    },
  });

  const orders: Order[] = response?.data || [];

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      pending: 'bg-yellow-100 text-yellow-800',
      confirmed: 'bg-blue-100 text-blue-800',
      preparing: 'bg-purple-100 text-purple-800',
      ready: 'bg-green-100 text-green-800',
      served: 'bg-gray-100 text-gray-800',
      completed: 'bg-green-100 text-green-800',
      cancelled: 'bg-red-100 text-red-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const getOrderTypeIcon = (type: string) => {
    const icons: Record<string, string> = {
      dine_in: '🍽️',
      takeaway: '🥡',
      delivery: '🚚',
    };
    return icons[type] || '📦';
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <p className="text-red-600 text-xl">Failed to load orders</p>
        <p className="text-gray-600 mt-2">Please try again later</p>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="text-6xl mb-4">📦</div>
        <h2 className="text-2xl font-bold mb-4">No orders yet</h2>
        <p className="text-gray-600 mb-8">Start by placing your first order!</p>
        <Link
          to="/menu"
          className="inline-block bg-orange-600 text-white px-8 py-3 rounded-lg font-semibold hover:bg-orange-700 transition"
        >
          Browse Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">My Orders</h1>
        <Link
          to="/menu"
          className="bg-orange-600 text-white px-6 py-2 rounded-lg font-semibold hover:bg-orange-700 transition"
        >
          New Order
        </Link>
      </div>

      <div className="space-y-4">
        {orders.map((order) => (
          <div key={order.id} className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition">
            {/* Order Header */}
            <div className="flex justify-between items-start mb-4">
              <div>
                <div className="flex items-center space-x-3 mb-2">
                  <span className="text-2xl">{getOrderTypeIcon(order.order_type)}</span>
                  <h3 className="font-bold text-lg">Order #{order.order_number}</h3>
                </div>
                <p className="text-gray-600 text-sm">
                  {format(new Date(order.ordered_at), 'PPp')}
                </p>
              </div>
              <span className={`px-4 py-2 rounded-full text-sm font-semibold ${getStatusColor(order.status)}`}>
                {order.status.replace('_', ' ').toUpperCase()}
              </span>
            </div>

            {/* Order Items */}
            <div className="border-t border-b py-4 mb-4">
              <h4 className="font-semibold mb-3">Items:</h4>
              <div className="space-y-2">
                {order.items.map((item, index) => (
                  <div key={index} className="flex justify-between text-sm">
                    <span className="text-gray-700">
                      {item.quantity}x {item.menu_item?.name || 'Item'}
                    </span>
                    <span className="font-medium">₹{(item.unit_price * item.quantity).toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Order Footer */}
            <div className="flex justify-between items-center">
              <div>
                <span className="text-gray-600">Total Amount:</span>
                <span className="ml-2 text-xl font-bold text-orange-600">
                  ₹{order.total_amount.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center space-x-4">
                <button
                  type="button"
                  onClick={() => setSelectedHelpOrder(order)}
                  className="bg-orange-50 text-orange-600 border border-orange-200 px-4 py-1.5 rounded-lg hover:bg-orange-100 font-medium text-sm transition"
                >
                  Get Help
                </button>
                <Link
                  to={`/orders/${order.id}`}
                  className="text-orange-600 hover:text-orange-700 font-medium"
                >
                  View Details →
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>

      {selectedHelpOrder && (
        <GetHelpModal
          isOpen={!!selectedHelpOrder}
          onClose={() => setSelectedHelpOrder(null)}
          orderId={selectedHelpOrder.id}
          orderNumber={selectedHelpOrder.order_number}
        />
      )}
    </div>
  );
}

 
