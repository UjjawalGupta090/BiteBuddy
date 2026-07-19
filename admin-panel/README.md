# BiteBuddy Admin Panel - Management Dashboard

## Overview
Comprehensive management interface for restaurant administrators to monitor operations, manage resources, and analyze business performance.

## Features
- 📊 **Analytics Dashboard**: Real-time statistics and charts
- 👥 **Customer Management**: View and manage customer database
- 📦 **Order Management**: Track and manage all orders
- 📅 **Reservation Management**: Handle table bookings
- 📈 **Revenue Analytics**: Track financial performance
- ⭐ **Review Management**: Monitor customer feedback
- 👨‍💼 **Staff Management**: Manage restaurant staff
- ⚙️ **Settings**: Configure system parameters

## Tech Stack
- React 18 + TypeScript
- Vite 8 (build tool)
- Tailwind CSS
- TanStack React Query
- Recharts (analytics charts)
- Lucide React (icons)
- React Router v6

## Installation

```bash
# Install dependencies
npm install --legacy-peer-deps

# Start development server
npm run dev

# Build for production
npm run build
```

## Running

The admin panel runs on **http://localhost:5175**

Make sure the backend API is running on http://localhost:3000

## Dashboard Features

### Statistics Cards
- Total Revenue (₹1.53Cr)
- Total Customers (88,055)
- Total Orders (15,420)
- Average Order Value (₹17,377)
- Today's Orders
- Active Reservations
- Average Rating
- New Customers Today

### Analytics Charts
- Revenue Trend (Line Chart)
- Weekly Orders (Bar Chart)
- Customer Growth
- Order Distribution

### Recent Activity Feed
- New orders
- Reservations
- Customer registrations
- Reviews
- Order completions

### Quick Actions
- View All Orders
- Manage Customers
- Handle Reservations

## Pages (Planned)

1. **Dashboard** ✅ - Overview with statistics and charts
2. **Customers** - Customer database with search and filters
3. **Orders** - Order management and tracking
4. **Reservations** - Table booking management
5. **Menu** - Menu item management
6. **Staff** - Staff management
7. **Reports** - Detailed analytics and reports
8. **Settings** - System configuration

## Usage

### Dashboard
- View real-time statistics
- Monitor revenue trends
- Track order volumes
- See recent activity
- Quick access to key functions

### Navigation
- Sidebar navigation for all sections
- Active page highlighting
- User profile in header
- Logout functionality

## Integration

Connects to:
- Backend API for all data
- Same PostgreSQL database
- JWT authentication system
- Real-time updates via polling

## Development

```bash
# Run in development mode
npm run dev

# Type checking
tsc --noEmit

# Build for production
npm run build

# Preview production build
npm run preview
```

## Environment Variables

Create `.env` file:
```env
VITE_API_URL=http://localhost:3000/api/v1
```

## Deployment

- Deploy on separate subdomain (e.g., admin.bitebuddy.com)
- Require admin authentication
- Use HTTPS for security
- Restrict access to authorized personnel

## Security

- Admin-only access
- JWT authentication required
- Role-based permissions
- Secure API communication
- Session management

## Future Enhancements

- [ ] Advanced filtering and search
- [ ] Export reports to PDF/Excel
- [ ] Email notifications
- [ ] Real-time WebSocket updates
- [ ] Multi-restaurant support
- [ ] Advanced analytics
- [ ] Inventory management
- [ ] Staff scheduling
- [ ] Promotion management
- [ ] Customer segmentation

## License

MIT