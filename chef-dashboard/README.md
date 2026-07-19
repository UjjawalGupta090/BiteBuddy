# BiteBuddy Chef Dashboard - Kitchen Display System

## Overview
Real-time Kitchen Display System (KDS) for restaurant kitchen staff to manage and track orders efficiently.

## Features
- 🔄 **Real-time Updates**: Auto-refresh every 3 seconds
- 🔔 **Audio Notifications**: Sound alerts for new orders
- ⏱️ **Time Tracking**: Visual indicators for order age
- 🎨 **Status Management**: Easy status updates (Confirmed → Preparing → Ready → Served)
- 📊 **Order Filtering**: View active orders or all orders
- 🚨 **Priority Alerts**: Color-coded borders for urgent orders
- 📱 **Responsive Design**: Works on tablets and large displays

## Tech Stack
- React 18 + TypeScript
- Vite 8 (build tool)
- Tailwind CSS
- TanStack React Query (data fetching)
- Axios (HTTP client)
- date-fns (date formatting)
- Socket.IO Client (real-time updates - ready)

## Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build
```

## Running

The chef dashboard runs on **http://localhost:5174** (different port from guest app)

Make sure the backend API is running on http://localhost:3000

## Order Status Flow

1. **Confirmed** (Blue) - New order received
2. **Preparing** (Yellow) - Chef is working on it
3. **Ready** (Green) - Order is ready for pickup/serving
4. **Served** (Gray) - Order has been delivered to customer

## Priority System

Orders are color-coded by age:
- **Red Border (4px)**: >30 minutes old - URGENT
- **Orange Border (2px)**: >20 minutes old - Priority
- **Gray Border**: <20 minutes old - Normal

## Features in Detail

### Real-time Updates
- Automatically fetches new orders every 3 seconds
- No manual refresh needed
- Instant status updates across all devices

### Audio Notifications
- Plays sound when new orders arrive
- Can be toggled on/off
- Helps kitchen staff stay aware of incoming orders

### Order Cards
Each order card displays:
- Order number and type (dine-in/takeaway/delivery)
- Table number or customer name
- Time since order was placed
- All order items with quantities
- Special instructions (highlighted in orange)
- Preparation time estimates
- Current status
- Action buttons for status updates

### Filtering
- **Active Orders**: Shows only confirmed and preparing orders
- **All Orders**: Shows all orders including completed ones

## Usage

1. **New Order Arrives**
   - Card appears with blue "CONFIRMED" badge
   - Audio notification plays (if enabled)
   - Card pulses to draw attention

2. **Start Preparing**
   - Click "Start Preparing" button
   - Status changes to yellow "PREPARING"

3. **Mark as Ready**
   - Click "Mark as Ready" when food is done
   - Status changes to green "READY"
   - Waitstaff can now pick up the order

4. **Mark as Served**
   - Click "Mark as Served" after delivery
   - Status changes to gray "SERVED"
   - Order moves to completed

## Keyboard Shortcuts (Future)
- `R` - Refresh orders
- `S` - Toggle sound
- `F` - Toggle filter
- `1-9` - Quick status update for order

## Display Recommendations

### Hardware
- Large tablet (10"+ screen) or monitor
- Wall-mounted or counter-mounted display
- Touch screen for easy interaction

### Settings
- Keep sound enabled during busy hours
- Use "Active Orders" filter to reduce clutter
- Position display where all kitchen staff can see it

## Integration

The chef dashboard integrates with:
- Backend API for order data
- Real-time updates via polling (Socket.IO ready for future)
- Same authentication system as other apps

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

Can be deployed separately from guest app:
- Different subdomain (e.g., kitchen.bitebuddy.com)
- Internal network only for security
- Requires authentication (chef/staff role)

## Future Enhancements

- [ ] WebSocket integration for instant updates
- [ ] Multi-station support (grill, fryer, salad, etc.)
- [ ] Order preparation time tracking
- [ ] Kitchen performance analytics
- [ ] Voice commands
- [ ] Printer integration
- [ ] Bump bar support
- [ ] Order routing by station

## License

MIT