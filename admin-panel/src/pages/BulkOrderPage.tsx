import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { adminAPI, menuAPI } from '../lib/api';
import { Package, Plus, Trash2, Calendar, Clock, MapPin, Building2 } from 'lucide-react';

interface OrderItem {
  menu_item_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
}

export default function BulkOrderPage() {
  const [formData, setFormData] = useState({
    corporate_name: '',
    customer_name: '',
    customer_email: '',
    customer_mobile: '',
    delivery_address: '',
    delivery_date: '',
    delivery_time: '',
    special_instructions: '',
  });

  const [items, setItems] = useState<OrderItem[]>([]);
  const [selectedMenuItem, setSelectedMenuItem] = useState('');

  // Fetch menu items
  const { data: menuItems } = useQuery({
    queryKey: ['menu-items'],
    queryFn: async () => {
      const res = await menuAPI.getItems();
      return res.data?.data || res.data || [];
    },
  });

  // Create bulk order mutation
  const createOrderMutation = useMutation({
    mutationFn: async () => {
      return await adminAPI.createBulkOrder({
        ...formData,
        items,
      });
    },
    onSuccess: () => {
      alert('Bulk order created successfully!');
      // Reset form
      setFormData({
        corporate_name: '',
        customer_name: '',
        customer_email: '',
        customer_mobile: '',
        delivery_address: '',
        delivery_date: '',
        delivery_time: '',
        special_instructions: '',
      });
      setItems([]);
    },
    onError: (error: any) => {
      alert(error.response?.data?.error?.message || 'Failed to create bulk order');
    },
  });

  const handleAddItem = () => {
    if (!selectedMenuItem) return;

    const menuItem = menuItems?.find((item: any) => item.id === selectedMenuItem);
    if (!menuItem) return;

    const existingItem = items.find((item) => item.menu_item_id === selectedMenuItem);
    if (existingItem) {
      setItems(
        items.map((item) =>
          item.menu_item_id === selectedMenuItem
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      );
    } else {
      setItems([
        ...items,
        {
          menu_item_id: menuItem.id,
          item_name: menuItem.name,
          quantity: 1,
          unit_price: menuItem.price,
        },
      ]);
    }
    setSelectedMenuItem('');
  };

  const handleUpdateQuantity = (menu_item_id: string, delta: number) => {
    setItems(
      items
        .map((item) =>
          item.menu_item_id === menu_item_id
            ? { ...item, quantity: Math.max(1, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (menu_item_id: string) => {
    setItems(items.filter((item) => item.menu_item_id !== menu_item_id));
  };

  const subtotal = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const tax = subtotal * 0.05;
  const total = subtotal + tax;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      alert('Please add at least one item');
      return;
    }
    createOrderMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Corporate Bulk Order</h1>
          <p className="text-gray-500 mt-1">Create large orders for corporate clients and events</p>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-purple-100 text-purple-700 rounded-lg">
          <Package className="w-5 h-5" />
          <span className="font-semibold">Bulk Order System</span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Customer & Delivery Info */}
        <div className="lg:col-span-2 space-y-6">
          {/* Corporate Information */}
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="flex items-center gap-2 mb-4">
              <Building2 className="w-5 h-5 text-purple-600" />
              <h2 className="text-xl font-bold text-gray-800">Corporate Information</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.corporate_name}
                  onChange={(e) => setFormData({ ...formData, corporate_name: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  placeholder="e.g., Tech Corp Inc."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Contact Person *
                </label>
                <input
                  type="text"
                  required
                  value={formData.customer_name}
                  onChange={(e) => setFormData({ ...formData, customer_name: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  placeholder="John Doe"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  value={formData.customer_mobile}
                  onChange={(e) => setFormData({ ...formData, customer_mobile: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={formData.customer_email}
                  onChange={(e) => setFormData({ ...formData, customer_email: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  placeholder="contact@company.com"
                />
              </div>
            </div>
          </div>

          {/* Delivery Information */}
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="flex items-center gap-2 mb-4">
              <MapPin className="w-5 h-5 text-purple-600" />
              <h2 className="text-xl font-bold text-gray-800">Delivery Information</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Delivery Address *
                </label>
                <textarea
                  required
                  value={formData.delivery_address}
                  onChange={(e) => setFormData({ ...formData, delivery_address: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  rows={3}
                  placeholder="Full delivery address with landmark"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Calendar className="w-4 h-4 inline mr-1" />
                    Delivery Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.delivery_date}
                    onChange={(e) => setFormData({ ...formData, delivery_date: e.target.value })}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Clock className="w-4 h-4 inline mr-1" />
                    Delivery Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={formData.delivery_time}
                    onChange={(e) => setFormData({ ...formData, delivery_time: e.target.value })}
                    className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Special Instructions
                </label>
                <textarea
                  value={formData.special_instructions}
                  onChange={(e) => setFormData({ ...formData, special_instructions: e.target.value })}
                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
                  rows={2}
                  placeholder="Any special requirements or notes"
                />
              </div>
            </div>
          </div>

          {/* Order Items */}
          <div className="bg-white rounded-xl shadow-md p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Order Items</h2>
            
            {/* Add Item */}
            <div className="flex gap-2 mb-4">
              <select
                value={selectedMenuItem}
                onChange={(e) => setSelectedMenuItem(e.target.value)}
                className="flex-1 px-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-500 focus:outline-none"
              >
                <option value="">Select menu item...</option>
                {menuItems?.map((item: any) => (
                  <option key={item.id} value={item.id}>
                    {item.name} - ₹{item.price}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddItem}
                disabled={!selectedMenuItem}
                className="px-6 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-semibold rounded-lg transition flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>

            {/* Items List */}
            {items.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <Package className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p>No items added yet</p>
              </div>
            ) : (
              <div className="space-y-2">
                {items.map((item) => (
                  <div
                    key={item.menu_item_id}
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                  >
                    <div className="flex-1">
                      <p className="font-semibold text-gray-800">{item.item_name}</p>
                      <p className="text-sm text-gray-500">₹{item.unit_price} each</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2 bg-white rounded-lg px-3 py-1 border">
                        <button
                          type="button"
                          onClick={() => handleUpdateQuantity(item.menu_item_id, -1)}
                          className="text-purple-600 hover:text-purple-700 font-bold"
                        >
                          −
                        </button>
                        <span className="font-semibold min-w-[30px] text-center">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQuantity(item.menu_item_id, 1)}
                          className="text-purple-600 hover:text-purple-700 font-bold"
                        >
                          +
                        </button>
                      </div>
                      <span className="font-bold text-gray-800 min-w-[80px] text-right">
                        ₹{(item.unit_price * item.quantity).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.menu_item_id)}
                        className="text-red-500 hover:text-red-700 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column - Order Summary */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl shadow-md p-6 sticky top-4">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Order Summary</h2>
            
            <div className="space-y-3 mb-6">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Tax (5%)</span>
                <span>₹{tax.toFixed(2)}</span>
              </div>
              <div className="border-t pt-3 flex justify-between text-xl font-bold text-gray-800">
                <span>Total</span>
                <span className="text-purple-600">₹{total.toFixed(2)}</span>
              </div>
            </div>

            <div className="space-y-2 mb-6 text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4" />
                <span>{items.length} item types</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold">Total Quantity:</span>
                <span>{items.reduce((sum, item) => sum + item.quantity, 0)} units</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={items.length === 0 || createOrderMutation.isPending}
              className="w-full py-3 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-400 text-white font-bold rounded-lg transition"
            >
              {createOrderMutation.isPending ? 'Creating Order...' : 'Create Bulk Order'}
            </button>

            <p className="text-xs text-gray-500 text-center mt-4">
              Order will be sent to kitchen for preparation
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}

 