import { useState, useEffect } from 'react';
import { adminAPI } from '../lib/api';
import { Search, User, Phone, Mail, Calendar, ShoppingBag, DollarSign, ChevronRight } from 'lucide-react';

interface Customer {
  id: string;
  full_name: string;
  email: string;
  mobile: string;
  created_at: string;
  order_count: number;
  total_spent: number;
  last_order_date: string | null;
}

interface CustomerOrder {
  id: string;
  order_number: string;
  order_type: string;
  total_amount: number;
  payment_status: string;
  status: string;
  created_at: string;
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCustomers, setTotalCustomers] = useState(0);

  const fetchCustomers = async (page = 1, search = '') => {
    setLoading(true);
    try {
      const response = await adminAPI.getAllCustomers({
        search,
        page,
        limit: 20,
      });
      setCustomers(response.data.data || []);
      setTotalPages(response.data.pagination?.totalPages || 1);
      setTotalCustomers(response.data.pagination?.total || 0);
      setCurrentPage(page);
    } catch (error) {
      console.error('Error fetching customers:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomerOrders = async (customerId: string) => {
    setOrdersLoading(true);
    try {
      const response = await adminAPI.getAllOrders({
        page: 1,
        limit: 50,
      });
      // Filter orders for this customer
      const orders = response.data.data.filter((order: any) => order.customer_id === customerId);
      setCustomerOrders(orders);
    } catch (error) {
      console.error('Error fetching customer orders:', error);
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers(1, searchQuery);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchCustomers(1, searchQuery);
  };

  const handleCustomerClick = (customer: Customer) => {
    setSelectedCustomer(customer);
    fetchCustomerOrders(customer.id);
  };

  const formatCurrency = (amount: number | string | null | undefined) => {
    const val = typeof amount === 'string' ? parseFloat(amount) : amount;
    return `₹${(val || 0).toFixed(2)}`;
  };
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Customer Management</h1>
        <p className="text-gray-600 mt-1">View and manage customer information and order history</p>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSearch} className="flex gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, email, or mobile..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <button
          type="submit"
          className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Search
        </button>
      </form>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-gray-500">Loading customers...</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Customers List */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">
                Customers ({totalCustomers > 0 ? `${totalCustomers.toLocaleString()} total` : customers.length})
              </h2>
              {totalPages > 1 && (
                <div className="flex gap-2">
                  <button
                    onClick={() => fetchCustomers(currentPage - 1, searchQuery)}
                    disabled={currentPage === 1}
                    className="px-3 py-1 border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                  >
                    Previous
                  </button>
                  <span className="px-3 py-1 text-gray-600">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    onClick={() => fetchCustomers(currentPage + 1, searchQuery)}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1 border border-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3 max-h-[600px] overflow-y-auto">
              {customers.map((customer) => (
                <div
                  key={customer.id}
                  onClick={() => handleCustomerClick(customer)}
                  className={`bg-white rounded-lg shadow p-4 cursor-pointer transition-all ${
                    selectedCustomer?.id === customer.id
                      ? 'ring-2 ring-blue-500'
                      : 'hover:shadow-md'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                        <User className="w-6 h-6 text-blue-600" />
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-900">{customer.full_name}</h3>
                        <div className="space-y-1 mt-1">
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Mail className="w-4 h-4" />
                            <span>{customer.email}</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Phone className="w-4 h-4" />
                            <span>{customer.mobile}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400" />
                  </div>

                  <div className="mt-3 pt-3 border-t border-gray-200 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <div className="text-gray-600">Orders</div>
                      <div className="font-semibold text-gray-900">{customer.order_count || 0}</div>
                    </div>
                    <div>
                      <div className="text-gray-600">Total Spent</div>
                      <div className="font-semibold text-gray-900">
                        {formatCurrency(Number(customer.total_spent) || 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-gray-600">Member Since</div>
                      <div className="font-semibold text-gray-900">{formatDate(customer.created_at)}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Customer Details */}
          <div className="lg:sticky lg:top-6 lg:self-start">
            {!selectedCustomer ? (
              <div className="bg-white rounded-lg shadow p-12 text-center">
                <User className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Select a Customer</h3>
                <p className="text-gray-600">Click on a customer to view their details and order history</p>
              </div>
            ) : (
              <div className="bg-white rounded-lg shadow overflow-hidden">
                {/* Customer Header */}
                <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 text-white">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center">
                      <User className="w-8 h-8" />
                    </div>
                    <div>
                      <h2 className="text-2xl font-bold">{selectedCustomer.full_name}</h2>
                      <p className="text-blue-100 mt-1">Customer ID: {selectedCustomer.id.slice(0, 8)}</p>
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Contact Information */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Contact Information</h3>
                    <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                      <div className="flex items-center gap-3">
                        <Mail className="w-5 h-5 text-gray-400" />
                        <span className="text-gray-900">{selectedCustomer.email}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Phone className="w-5 h-5 text-gray-400" />
                        <span className="text-gray-900">{selectedCustomer.mobile}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <Calendar className="w-5 h-5 text-gray-400" />
                        <span className="text-gray-900">
                          Member since {formatDate(selectedCustomer.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Statistics */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">Statistics</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-blue-50 rounded-lg p-4">
                        <div className="flex items-center gap-2 text-blue-600 mb-1">
                          <ShoppingBag className="w-5 h-5" />
                          <span className="text-sm font-medium">Total Orders</span>
                        </div>
                        <div className="text-2xl font-bold text-gray-900">
                          {selectedCustomer.order_count || 0}
                        </div>
                      </div>
                      <div className="bg-green-50 rounded-lg p-4">
                        <div className="flex items-center gap-2 text-green-600 mb-1">
                          <DollarSign className="w-5 h-5" />
                          <span className="text-sm font-medium">Total Spent</span>
                        </div>
                        <div className="text-2xl font-bold text-gray-900">
                          {formatCurrency(Number(selectedCustomer.total_spent) || 0)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Order History */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-3">
                      Order History ({customerOrders.length})
                    </h3>
                    {ordersLoading ? (
                      <div className="text-center py-8 text-gray-500">Loading orders...</div>
                    ) : customerOrders.length === 0 ? (
                      <div className="text-center py-8 text-gray-500">No orders yet</div>
                    ) : (
                      <div className="space-y-3 max-h-[400px] overflow-y-auto">
                        {customerOrders.map((order) => (
                          <div key={order.id} className="border border-gray-200 rounded-lg p-4">
                            <div className="flex items-start justify-between mb-2">
                              <div>
                                <p className="font-semibold text-gray-900">#{order.order_number}</p>
                                <p className="text-sm text-gray-600">{formatDateTime(order.created_at)}</p>
                              </div>
                              <div className="text-right">
                                <p className="font-semibold text-gray-900">
                                  {formatCurrency(order.total_amount)}
                                </p>
                                <span
                                  className={`inline-block px-2 py-1 text-xs font-medium rounded mt-1 ${
                                    order.payment_status === 'paid'
                                      ? 'bg-green-100 text-green-800'
                                      : 'bg-orange-100 text-orange-800'
                                  }`}
                                >
                                  {order.payment_status}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded">
                                {order.order_type}
                              </span>
                              <span
                                className={`px-2 py-1 rounded ${
                                  order.status === 'completed'
                                    ? 'bg-green-100 text-green-800'
                                    : order.status === 'preparing'
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-gray-100 text-gray-800'
                                }`}
                              >
                                {order.status}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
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

 