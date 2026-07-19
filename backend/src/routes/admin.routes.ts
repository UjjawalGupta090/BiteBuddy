import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { readLimiter } from '../middleware/rateLimiter.middleware';

const router = Router();

// All admin routes require authentication
router.use(authenticate);

// Dashboard & Analytics (with lenient rate limiting for polling)
router.get('/dashboard/stats', authorize('Admin', 'Manager'), readLimiter, adminController.getDashboardStats);
router.get('/dashboard/revenue-trend', authorize('Admin', 'Manager'), readLimiter, adminController.getRevenueTrend);
router.get('/dashboard/weekly-orders', authorize('Admin', 'Manager'), readLimiter, adminController.getWeeklyOrders);

// Orders Management (with lenient rate limiting for polling)
// Waiters and Delivery Persons can view and update order status (e.g. out_for_delivery, delivered, etc.)
router.get('/orders', authorize('Admin', 'Manager', 'Waiter', 'Delivery Person'), readLimiter, adminController.getAllOrders);
router.patch('/orders/:id/status', authorize('Admin', 'Manager', 'Waiter', 'Delivery Person'), adminController.updateOrderStatus);

// Bulk Orders (Corporate)
router.post('/orders/bulk', authorize('Admin', 'Manager'), adminController.createBulkOrder);

// Customer Management (with lenient rate limiting for search)
router.get('/customers', authorize('Admin', 'Manager'), readLimiter, adminController.getAllCustomers);

// Reservations Management (with lenient rate limiting for polling)
router.get('/reservations', authorize('Admin', 'Manager', 'Reception'), readLimiter, adminController.getAllReservations);

// Session Management (with lenient rate limiting for polling)
// Waiters and Receptionists can view active sessions
router.get('/sessions/active', authorize('Admin', 'Manager', 'Waiter', 'Reception'), readLimiter, adminController.getActiveSessions);
router.get('/sessions/:sessionCode', authorize('Admin', 'Manager', 'Waiter', 'Reception'), readLimiter, adminController.getSessionDetails);
router.post('/sessions/:sessionCode/end', authorize('Admin', 'Manager'), adminController.endSession);
router.post('/sessions/end-all', authorize('Admin', 'Manager'), adminController.endAllSessions);

// Waiter Pickup Tasks Queue
router.get('/waiter/pickup-tasks', authorize('Admin', 'Manager', 'Waiter'), readLimiter, adminController.getWaiterPickupTasks);
router.patch('/waiter/pickup-tasks/:taskId', authorize('Admin', 'Manager', 'Waiter'), adminController.updateWaiterPickupTask);

// Real-time Staff Ping notification route
router.post('/ping-staff', authorize('Admin', 'Manager'), adminController.pingStaff);

export default router;

 

 