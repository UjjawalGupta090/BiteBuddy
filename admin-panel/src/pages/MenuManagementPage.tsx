import { useState, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { menuAPI } from '../lib/api';
import { Search, Plus, Trash2, Utensils, AlertCircle, X, CheckCircle, Edit2 } from 'lucide-react';

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number | string;
  item_code: string | null;
  is_veg: boolean;
  is_available: boolean;
  category_id: string | null;
  category: string;
}

interface Category {
  id: string;
  name: string;
}

export default function MenuManagementPage() {
  const user = useAuthStore((state) => state.user);
  const isAuthorized = user?.role === 'Admin' || user?.role === 'Manager';

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: '',
    category_id: '',
    is_veg: true,
    is_available: true,
    item_code: '',
  });
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [modalError, setModalError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleOpenEditModal = (item: MenuItem) => {
    setModalError('');
    setEditingItemId(item.id);
    const itemPrice = typeof item.price === 'string' ? item.price : item.price.toString();
    setFormData({
      name: item.name,
      description: item.description || '',
      price: itemPrice,
      category_id: item.category_id || '',
      is_veg: item.is_veg,
      is_available: item.is_available,
      item_code: item.item_code || '',
    });
    setIsModalOpen(true);
  };

  // Fetch Categories & Menu Items
  const fetchData = async () => {
    setLoading(true);
    try {
      const [categoriesRes, itemsRes] = await Promise.all([
        menuAPI.getCategories(),
        menuAPI.getItems(),
      ]);
      setCategories(categoriesRes.data.data || []);
      setMenuItems(itemsRes.data.data || []);
    } catch (err) {
      console.error('Failed to load menu data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleDeleteItem = async (id: string) => {
    if (!confirm('Are you sure you want to delete this menu item?')) return;
    try {
      await menuAPI.deleteItem(id);
      setSuccessMessage('Menu item deleted successfully!');
      setTimeout(() => setSuccessMessage(''), 4000);
      // Refresh items
      const itemsRes = await menuAPI.getItems();
      setMenuItems(itemsRes.data.data || []);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.error?.message || 'Failed to delete menu item.');
      setTimeout(() => setErrorMessage(''), 4000);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    setIsSubmitting(true);

    if (!formData.name || !formData.price || !formData.category_id) {
      setModalError('Please fill in all required fields.');
      setIsSubmitting(false);
      return;
    }

    try {
      const payload = {
        name: formData.name,
        description: formData.description || undefined,
        price: parseFloat(formData.price),
        category_id: formData.category_id,
        is_veg: formData.is_veg,
        is_available: formData.is_available,
        item_code: formData.item_code || `ITM-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      };

      if (editingItemId) {
        await menuAPI.updateItem(editingItemId, payload);
        setSuccessMessage('Menu item updated successfully!');
      } else {
        await menuAPI.createItem(payload);
        setSuccessMessage('Menu item added successfully!');
      }

      setTimeout(() => setSuccessMessage(''), 4000);
      setIsModalOpen(false);
      setEditingItemId(null);
      // Reset form
      setFormData({
        name: '',
        description: '',
        price: '',
        category_id: '',
        is_veg: true,
        is_available: true,
        item_code: '',
      });
      // Refresh items
      const itemsRes = await menuAPI.getItems();
      setMenuItems(itemsRes.data.data || []);
    } catch (err: any) {
      setModalError(err.response?.data?.error?.message || `Failed to ${editingItemId ? 'update' : 'create'} menu item.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered menu items list
  const filteredItems = menuItems.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (item.item_code && item.item_code.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesCategory = selectedCategory === 'all' || item.category_id === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const formatCurrency = (amount: number | string) => {
    const val = typeof amount === 'string' ? parseFloat(amount) : amount;
    return `₹${val.toFixed(2)}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Menu Management</h1>
          <p className="text-gray-600 mt-1">Configure and manage your restaurant menu items, categories, and pricing</p>
        </div>
        {isAuthorized && (
          <button
            onClick={() => {
              setModalError('');
              setEditingItemId(null);
              setFormData({
                name: '',
                description: '',
                price: '',
                category_id: '',
                is_veg: true,
                is_available: true,
                item_code: '',
              });
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-md transition"
          >
            <Plus className="w-5 h-5" />
            Add Menu Item
          </button>
        )}
      </div>

      {successMessage && (
        <div className="p-4 bg-green-50 border border-green-200 text-green-700 rounded-xl flex items-center gap-2">
          <CheckCircle className="w-5 h-5 flex-shrink-0 text-green-600 animate-pulse" />
          <span className="font-medium text-sm">{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-2">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600" />
          <span className="font-medium text-sm">{errorMessage}</span>
        </div>
      )}

      {/* Filters & Search */}
      <div className="bg-white p-4 rounded-xl shadow flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search menu items..."
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
          />
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 text-xs font-semibold rounded-full transition-colors ${
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            All Items
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Items Grid */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <p className="text-gray-500 font-medium">Loading menu items...</p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-xl shadow p-12 text-center">
          <Utensils className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-1">No Menu Items Found</h3>
          <p className="text-gray-500 max-w-sm mx-auto">We couldn't find any items matching your filters. Try adding a new item or adjusting search query.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className={`bg-white rounded-xl shadow overflow-hidden flex flex-col justify-between border transition-all hover:shadow-lg ${
                !item.is_available ? 'opacity-75 border-red-200' : 'border-gray-200'
              }`}
            >
              {/* Card Banner / Header */}
              <div className={`p-4 ${item.is_veg ? 'bg-green-50' : 'bg-red-50'} border-b border-gray-100 flex justify-between items-center`}>
                <div className="flex items-center space-x-2">
                  <span className={`w-3 h-3 rounded-full ${item.is_veg ? 'bg-green-500' : 'bg-red-500'}`} />
                  <span className={`text-xs font-bold ${item.is_veg ? 'text-green-700' : 'text-red-700'}`}>
                    {item.is_veg ? 'Veg' : 'Non-Veg'}
                  </span>
                </div>
                <span className="text-xs font-mono bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                  {item.item_code || 'No Code'}
                </span>
              </div>

              {/* Card Body */}
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-gray-900 text-lg leading-tight">{item.name}</h3>
                  <p className="text-xs text-blue-600 font-semibold uppercase tracking-wider mt-1">
                    {item.category}
                  </p>
                  <p className="text-sm text-gray-600 mt-2 line-clamp-3">
                    {item.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xl font-bold text-gray-900">
                    {formatCurrency(item.price)}
                  </span>
                  <div className="flex items-center space-x-2">
                    {item.is_available ? (
                      <span className="inline-flex items-center px-2 py-1 bg-green-50 text-green-700 text-xs font-semibold rounded border border-green-200">
                        Available
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-1 bg-red-50 text-red-700 text-xs font-semibold rounded border border-red-200">
                        Sold Out
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions Footer */}
              {isAuthorized && (
                <div className="bg-gray-50 px-5 py-3 border-t border-gray-100 flex justify-between">
                  <button
                    onClick={() => handleOpenEditModal(item)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-blue-600 hover:text-blue-800 hover:bg-blue-50 font-semibold rounded transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                    Edit Item
                  </button>
                  <button
                    onClick={() => handleDeleteItem(item.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-600 hover:text-red-800 hover:bg-red-50 font-semibold rounded transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Item
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal - Add Menu Item */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden animate-slide-up">
            <div className="bg-blue-600 px-6 py-4 text-white flex justify-between items-center">
              <h2 className="text-lg font-bold">{editingItemId ? 'Edit Menu Item' : 'Add New Menu Item'}</h2>
              <button onClick={() => setIsModalOpen(false)} className="text-blue-100 hover:text-white transition">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleCreateItem} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Item Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Garlic Naan"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Price (₹) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    placeholder="120.00"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Category <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={formData.category_id}
                    onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm bg-white"
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Item Code (Optional)
                  </label>
                  <input
                    type="text"
                    value={formData.item_code}
                    onChange={(e) => setFormData({ ...formData, item_code: e.target.value })}
                    placeholder="e.g. GAR-NAAN"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Dietary Classification
                  </label>
                  <div className="flex gap-4 mt-2">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="is_veg"
                        checked={formData.is_veg}
                        onChange={() => setFormData({ ...formData, is_veg: true })}
                        className="text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">Veg</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        name="is_veg"
                        checked={!formData.is_veg}
                        onChange={() => setFormData({ ...formData, is_veg: false })}
                        className="text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">Non-Veg</span>
                    </label>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="A brief explanation of the menu item..."
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none text-sm resize-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.is_available}
                      onChange={(e) => setFormData({ ...formData, is_available: e.target.checked })}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    <span className="text-sm font-semibold text-gray-700">Is Available in Stock</span>
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 font-semibold rounded-lg text-sm transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-sm transition shadow disabled:bg-blue-400"
                >
                  {isSubmitting ? 'Saving...' : editingItemId ? 'Save Changes' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
