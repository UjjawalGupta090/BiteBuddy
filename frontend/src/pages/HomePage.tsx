import { Link } from 'react-router-dom';

export default function HomePage() {
  return (
    <div className="space-y-16">
      {/* Hero Section */}
      <section className="text-center py-16 bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-2xl">
        <h1 className="text-5xl font-bold mb-4">Welcome to BiteBuddy</h1>
        <p className="text-xl mb-8">Delicious food, delivered to your table</p>
        <div className="flex justify-center space-x-4">
          <Link
            to="/menu"
            className="bg-white text-orange-600 px-8 py-3 rounded-lg font-semibold hover:bg-gray-100 transition"
          >
            View Menu
          </Link>
          <Link
            to="/reservations"
            className="bg-transparent border-2 border-white text-white px-8 py-3 rounded-lg font-semibold hover:bg-white hover:text-orange-600 transition"
          >
            Book a Table
          </Link>
        </div>
      </section>

      {/* Features */}
      <section>
        <h2 className="text-3xl font-bold text-center mb-12">Why Choose BiteBuddy?</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="text-center p-6 bg-white rounded-xl shadow-md">
            <div className="text-5xl mb-4">🍕</div>
            <h3 className="text-xl font-bold mb-2">Fresh Ingredients</h3>
            <p className="text-gray-600">
              We use only the freshest, locally-sourced ingredients in all our dishes.
            </p>
          </div>
          <div className="text-center p-6 bg-white rounded-xl shadow-md">
            <div className="text-5xl mb-4">⚡</div>
            <h3 className="text-xl font-bold mb-2">Fast Service</h3>
            <p className="text-gray-600">
              Quick preparation and delivery to ensure your food arrives hot and fresh.
            </p>
          </div>
          <div className="text-center p-6 bg-white rounded-xl shadow-md">
            <div className="text-5xl mb-4">⭐</div>
            <h3 className="text-xl font-bold mb-2">Top Rated</h3>
            <p className="text-gray-600">
              Loved by thousands of customers with 4.8+ star ratings.
            </p>
          </div>
        </div>
      </section>

      {/* Popular Items */}
      <section>
        <h2 className="text-3xl font-bold text-center mb-12">Popular Dishes</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            { name: 'Margherita Pizza', price: '₹299', emoji: '🍕' },
            { name: 'Chicken Burger', price: '₹199', emoji: '🍔' },
            { name: 'Pasta Alfredo', price: '₹249', emoji: '🍝' },
            { name: 'Caesar Salad', price: '₹179', emoji: '🥗' },
          ].map((item) => (
            <div key={item.name} className="bg-white rounded-xl shadow-md overflow-hidden hover:shadow-lg transition">
              <div className="h-48 bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center text-8xl">
                {item.emoji}
              </div>
              <div className="p-4">
                <h3 className="font-bold text-lg mb-2">{item.name}</h3>
                <div className="flex justify-between items-center">
                  <span className="text-orange-600 font-bold text-xl">{item.price}</span>
                  <Link
                    to="/menu"
                    className="bg-orange-600 text-white px-4 py-2 rounded-lg hover:bg-orange-700 transition"
                  >
                    Order Now
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-orange-100 rounded-2xl p-12 text-center">
        <h2 className="text-3xl font-bold mb-4">Ready to Order?</h2>
        <p className="text-xl text-gray-700 mb-8">
          Browse our full menu and place your order in minutes
        </p>
        <Link
          to="/menu"
          className="inline-block bg-orange-600 text-white px-8 py-3 rounded-lg font-semibold hover:bg-orange-700 transition"
        >
          Explore Menu
        </Link>
      </section>
    </div>
  );
}

 
