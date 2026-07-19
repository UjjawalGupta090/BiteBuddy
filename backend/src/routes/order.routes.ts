import { Router } from 'express';
import * as orderController from '../controllers/order.controller';
import { optionalAuth } from '../middleware/auth.middleware';

const router = Router();

// Order management routes
router.get('/orders', optionalAuth, orderController.getOrders);
router.get('/orders/:id', optionalAuth, orderController.getOrder);
router.post('/orders', orderController.createOrder);
router.patch('/orders/:id/status', optionalAuth, orderController.updateOrderStatus);
router.post('/orders/:id/payment', orderController.payOrder);
router.post('/orders/:id/instant-addons', orderController.addInstantAddon);

export default router;


 