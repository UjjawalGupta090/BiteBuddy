# BiteBuddy Frontend - Guest PWA Application

## Overview
Progressive Web Application (PWA) for BiteBuddy restaurant customers to browse menu, place orders, make reservations, and manage their profile.

## Tech Stack
- **Framework**: React 18 + TypeScript
- **Build Tool**: Vite 6
- **Styling**: Tailwind CSS
- **State Management**: Zustand (with persistence)
- **Data Fetching**: TanStack React Query
- **Routing**: React Router v6
- **HTTP Client**: Axios
- **PWA**: vite-plugin-pwa
- **Date Handling**: date-fns

## Features
- 🍕 Browse restaurant menu with categories and search
- 🛒 Shopping cart with quantity management
- 📦 Order placement and tracking
- 📅 Table reservations
- 👤 User profile management
- 🔐 JWT authentication with token refresh
- 📱 Progressive Web App (installable)
- 💾 Offline support with service workers
- 🎨 Responsive design with Tailwind CSS

## Project Structure
```
frontend/
├── public/
│   └── manifest.json          # PWA manifest
├── src/
│   ├── components/
│   │   └── Layout.tsx         # Main layout with header/nav/footer
│   ├── lib/
│   │   └── api.ts             # Axios client and API methods
│   ├── pages/
│   │   ├── HomePage.tsx       # Landing page
│   │   ├── MenuPage.tsx       # Menu browsing
│   │   ├── CartPage.tsx       # Shopping cart
│   │   ├── OrdersPage.tsx     # Order history
│   │   ├── ReservationsPage.tsx # Table reservations
│   │   ├── ProfilePage.tsx    # User profile
│   │   ├── LoginPage.tsx      # Login
│   │   └── RegisterPage.tsx   # Registration
│   ├── store/
│   │   ├── authStore.ts       # Authentication state
│   │   └── cartStore.ts       # Shopping cart state
│   ├── App.tsx                # Main app with routing
│   ├── main.tsx               # Entry point
│   └── index.css              # Global styles
├── vite.config.ts             # Vite configuration
├── tailwind.config.js         # Tailwind configuration
└── package.json
```

## Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Environment Variables

Create a `.env` file in the frontend directory:

```env
VITE_API_URL=http://localhost:3000/api/v1
```

## API Integration

The app connects to the backend API at `http://localhost:3000/api/v1` by default. All API calls include:
- Automatic JWT token attachment
- Token refresh on 401 errors
- Request/response interceptors
- Error handling

### Available API Methods

**Authentication**
- `authAPI.login(email, password)`
- `authAPI.register(data)`
- `authAPI.getProfile()`
- `authAPI.changePassword(currentPassword, newPassword)`

**Menu**
- `menuAPI.getItems(params)`
- `menuAPI.getItem(id)`

**Orders**
- `orderAPI.createOrder(data)`
- `orderAPI.getOrders(params)`
- `orderAPI.getOrder(id)`

**Reservations**
- `reservationAPI.createReservation(data)`
- `reservationAPI.getReservations(params)`
- `reservationAPI.updateStatus(id, status)`

**Customer**
- `customerAPI.getProfile()`
- `customerAPI.updateProfile(data)`

## State Management

### Auth Store (Zustand)
Manages user authentication state with localStorage persistence:
- User data
- Access token
- Refresh token
- Login/logout methods

### Cart Store (Zustand)
Manages shopping cart with localStorage persistence:
- Cart items
- Add/remove/update items
- Calculate totals
- Clear cart

## PWA Features

The app is configured as a Progressive Web App with:
- Service worker for offline support
- App manifest for installation
- Caching strategies
- Background sync
- Push notifications (ready)

## Routing

Protected routes require authentication:
- `/` - Home (public)
- `/menu` - Menu (public)
- `/cart` - Cart (public, checkout requires auth)
- `/orders` - Orders (protected)
- `/reservations` - Reservations (protected)
- `/profile` - Profile (protected)
- `/login` - Login (public)
- `/register` - Register (public)

## Development

```bash
# Run development server with hot reload
npm run dev

# Type checking
npm run type-check

# Lint code
npm run lint

# Format code
npm run format
```

## Building for Production

```bash
# Build optimized production bundle
npm run build

# Preview production build locally
npm run preview
```

The build output will be in the `dist/` directory.

## Deployment

The frontend can be deployed to:
- Vercel
- Netlify
- AWS S3 + CloudFront
- Any static hosting service

Make sure to:
1. Set the correct `VITE_API_URL` environment variable
2. Configure proper CORS on the backend
3. Set up SSL/HTTPS
4. Configure service worker caching

## Browser Support

- Chrome/Edge (latest)
- Firefox (latest)
- Safari (latest)
- Mobile browsers (iOS Safari, Chrome Mobile)

## Performance

- Code splitting by route
- Lazy loading of components
- Image optimization
- Service worker caching
- React Query caching
- Optimized bundle size

## Security

- JWT token storage in localStorage
- Automatic token refresh
- Protected routes
- Input validation
- XSS protection
- CSRF protection (via backend)

## Demo Credentials

For testing purposes:
- Email: `demo@bitebuddy.com`
- Password: `demo1234`

## License

MIT
