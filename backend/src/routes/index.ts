import { Router } from 'express';
import customerRoutes from './customer.routes';
import sessionRoutes from './session.routes';
import queueRoutes from './queue.routes';
import orderRoutes from './order.routes';
import adminRoutes from './admin.routes';
import customerAuthRoutes from './customer-auth.routes';
import staffAuthRoutes from './staff-auth.routes';
import reservationRoutes from './reservation.routes';
import reviewRoutes from './review.routes';
import complaintRoutes from './complaint.routes';
import { authenticate, authorize } from '../middleware/auth.middleware';


const router = Router();

// Legacy auth route - redirect to appropriate endpoint
router.get('/auth', (_req, res) => {
  res.json({
    message: 'BiteBuddy Auth Services',
    note: 'Please use specific auth endpoints',
    endpoints: {
      customer: '/auth/customer',
      staff: '/auth/staff',
    },
  });
});

// Separate authentication routes for customers and staff
router.use('/auth/customer', customerAuthRoutes);
router.use('/auth/staff', staffAuthRoutes);
router.use('/auth', staffAuthRoutes); // Legacy compatibility for /auth/login and /auth/register

// Mount all routes
router.use('/customers', customerRoutes);
router.use('/', sessionRoutes); // Session routes (public, no auth required)
router.use('/queue', queueRoutes); // Lobby Queue routes
router.use('/', orderRoutes); // Order routes (public for dine-in sessions)
router.use('/admin', adminRoutes); // Admin routes (requires authentication)

// Endpoint to retrieve host's local network IPv4 address
import os from 'os';
router.get('/network-ip', (_req, res) => {
  try {
    const interfaces = os.networkInterfaces();
    let localIp = 'localhost';
    for (const devName in interfaces) {
      const iface = interfaces[devName];
      if (iface) {
        for (let i = 0; i < iface.length; i++) {
          const alias = iface[i];
          if (alias.family === 'IPv4' && alias.address !== '127.0.0.1' && !alias.internal) {
            localIp = alias.address;
            break;
          }
        }
      }
      if (localIp !== 'localhost') break;
    }
    res.json({ success: true, ip: localIp });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to fetch network IP' } });
  }
});

// Entrance QR — generates a QR that points to the lobby
import QRCode from 'qrcode';
const entranceQrRouter = Router();
entranceQrRouter.get('/', async (req, res) => {
  try {
    let lobbyUrl = req.query.lobbyUrl as string;

    if (!lobbyUrl || lobbyUrl.trim() === '') {
      // Dynamically build the lobby URL from the request origin
      const host = req.get('host') || 'localhost:3000';
      // const protocol = req.get('x-forwarded-proto') || 'http'; // reserved for HTTPS
      // The lobby URL points to the frontend (port 5173 for Vite), not the backend
      // We determine the IP from the backend host and swap the port
      const ip = host.split(':')[0];
      lobbyUrl = `http://${ip}:5173/lobby`;
    }

    const qrDataUrl = await QRCode.toDataURL(lobbyUrl.trim(), {
      width: 300,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });

    res.json({
      success: true,
      data: {
        lobbyUrl: lobbyUrl.trim(),
        qrDataUrl,
        instructions: 'Print this QR code and place it at the restaurant entrance. Guests scan it to begin the check-in flow.',
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to generate entrance QR' } });
  }
});
router.use('/admin/entrance-qr', authenticate, authorize('Admin', 'Manager'), entranceQrRouter);

// Menu routes (inline for efficiency)
import { getCategories, getMenuItems, getMenuItem, createMenuItem, updateMenuItem, deleteMenuItem } from '../controllers/menu.controller';
const menuRouter = Router();
menuRouter.get('/', getMenuItems);
menuRouter.get('/categories', getCategories);
menuRouter.get('/items', getMenuItems); // Changed from '/' to '/items'
menuRouter.get('/items/:id', getMenuItem); // Changed from '/:id' to '/items/:id'
menuRouter.post('/items', authenticate, authorize('Admin', 'Manager'), createMenuItem); // Changed from '/' to '/items'
menuRouter.put('/items/:id', authenticate, authorize('Admin', 'Manager'), updateMenuItem); // Changed from '/:id' to '/items/:id'
menuRouter.delete('/items/:id', authenticate, authorize('Admin', 'Manager'), deleteMenuItem); // Changed from '/:id' to '/items/:id'
router.use('/menu', menuRouter);

// Order routes mounted from orderRoutes (at line 32)
// Note: router.use('/', orderRoutes) is already active and mounts '/orders'

// Reservation routes
router.use('/reservations', reservationRoutes);

// Payment routes (inline)
const paymentRouter = Router();
paymentRouter.post('/', async (req, res) => {
  try {
    const prisma = (await import('../config/database')).default();
    const { order_id, customer_id, amount, method, reference_id } = req.body;
    
    const payment = await prisma.payments.create({
      data: {
        restaurant_id: process.env.DEFAULT_RESTAURANT_ID!,
        order_id,
        customer_id,
        payment_number: `PAY-${Date.now()}`,
        amount,
        method,
        reference_id,
        status: 'completed',
        completed_at: new Date(),
      },
    });
    
    // Update order payment status
    await prisma.orders.update({
      where: { id: order_id },
      data: { payment_status: 'paid' },
    });
    
    res.status(201).json({ success: true, data: payment, message: 'Payment processed' });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to process payment' } });
  }
});
router.use('/payments', paymentRouter);

// Review routes
router.use('/reviews', reviewRoutes);

// Complaint routes
router.use('/complaints', complaintRoutes);

// Staff/Auth routes (inline)
const staffRouter = Router();
staffRouter.get('/', authenticate, authorize('Admin', 'Manager'), async (_req, res) => {
  try {
    const prisma = (await import('../config/database')).default();
    const staffMembers = await prisma.staff.findMany({
      select: {
        id: true,
        employee_id: true,
        full_name: true,
        email: true,
        phone: true,
        role: true,
        is_active: true,
        created_at: true,
      },
      orderBy: { full_name: 'asc' },
    });
    res.json({ success: true, data: staffMembers });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Failed to fetch staff members' } });
  }
});

staffRouter.delete('/:id', authenticate, authorize('Admin', 'Manager'), async (req, res) => {
  try {
    const prisma = (await import('../config/database')).default();
    const { id } = req.params;
    await prisma.staff.delete({
      where: { id: id as string },
    });
    res.json({ success: true, message: 'Staff member removed successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to remove staff member' } });
  }
});

staffRouter.post('/login', async (req, res) => {
  try {
    const prisma = (await import('../config/database')).default();
    const { email, password: _password } = req.body;
    
    const staff = await prisma.staff.findUnique({ where: { email } });
    if (!staff || !staff.is_active) {
      res.status(401).json({ success: false, error: { message: 'Invalid credentials' } });
      return;
    }
    
    // In production, verify password with bcrypt
    // For now, simple check
    res.json({
      success: true,
      data: {
        id: staff.id,
        name: staff.full_name,
        email: staff.email,
        role: staff.role,
        token: `JWT-TOKEN-${staff.id}`, // In production, generate real JWT
      },
      message: 'Login successful',
    });
  } catch (error) {
    res.status(500).json({ success: false, error: { message: 'Login failed' } });
  }
});
router.use('/staff', staffRouter);

export default router;

 
