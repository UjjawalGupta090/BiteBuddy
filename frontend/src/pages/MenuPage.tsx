import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { menuAPI } from '../lib/api';
import { useCartStore } from '../store/cartStore';

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  is_available: boolean;
  image_url?: string;
  preparation_time?: number;
}

export default function MenuPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const addItem = useCartStore((state) => state.addItem);

  const { data: response, isLoading, error } = useQuery({
    queryKey: ['menu', selectedCategory],
    queryFn: async () => {
      const res = await menuAPI.getItems(
        selectedCategory !== 'all' ? { category: selectedCategory } : undefined
      );
      return res.data;
    },
  });

  const menuItems = response?.data || [];

  const categories = ['all', 'appetizer', 'main_course', 'dessert', 'beverage', 'special'];

  const filteredItems = menuItems.filter((item: MenuItem) =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddToCart = (item: MenuItem) => {
    addItem({
      menu_item_id: item.id,
      name: item.name,
      price: Number(item.price),
      quantity: 1,
    });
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
        <p className="text-red-600 text-xl">Failed to load menu items</p>
        <p className="text-gray-600 mt-2">Please try again later</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="text-center">
        <h1 className="text-4xl font-bold mb-4">Our Menu</h1>
        <p className="text-gray-600 text-lg">Discover our delicious offerings</p>
      </div>

      {/* Search Bar */}
      <div className="max-w-2xl mx-auto">
        <input
          type="text"
          placeholder="Search for dishes..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full px-6 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap justify-center gap-3">
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => setSelectedCategory(category)}
            className={`px-6 py-2 rounded-full font-medium transition ${
              selectedCategory === category
                ? 'bg-orange-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            {category.replace('_', ' ').toUpperCase()}
          </button>
        ))}
      </div>

      {/* Menu Items Grid */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-600 text-xl">No items found</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item: MenuItem) => (
            <div
              key={item.id}
              className={`bg-white rounded-xl shadow-md overflow-hidden hover:shadow-lg transition ${
                !item.is_available ? 'opacity-60' : ''
              }`}
            >
              {/* Image Placeholder */}
              <div className="h-48 bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center">
                {item.image_url ? (
                  <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-6xl">🍽️</span>
                )}
              </div>

              {/* Content */}
              <div className="p-5">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-bold text-lg">{item.name}</h3>
                  <span className="bg-orange-100 text-orange-800 text-xs px-2 py-1 rounded">
                    {item.category.replace('_', ' ')}
                  </span>
                </div>

                <p className="text-gray-600 text-sm mb-4 line-clamp-2">
                  {item.description || 'Delicious dish prepared with care'}
                </p>

                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-orange-600 font-bold text-xl">₹{item.price}</span>
                    {item.preparation_time && (
                      <p className="text-gray-500 text-xs mt-1">⏱️ {item.preparation_time} mins</p>
                    )}
                  </div>

                  <button
                    onClick={() => handleAddToCart(item)}
                    disabled={!item.is_available}
                    className={`px-5 py-2 rounded-lg font-medium transition ${
                      item.is_available
                        ? 'bg-orange-600 text-white hover:bg-orange-700'
                        : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    {item.is_available ? 'Add to Cart' : 'Unavailable'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

 
