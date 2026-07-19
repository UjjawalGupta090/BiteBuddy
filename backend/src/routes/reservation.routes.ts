import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import * as reservationController from '../controllers/reservation.controller';

const router = Router();

// Public routes for slot check
router.get('/availability', reservationController.getAvailability);
router.get('/slots', reservationController.getAvailableSlots);

// Protected customer routes
router.post('/', authenticate, reservationController.createReservation);
router.get('/', authenticate, reservationController.listReservations);
router.get('/:id', authenticate, reservationController.getReservation);
router.patch('/:id', authenticate, reservationController.updateReservation);
router.delete('/:id', authenticate, reservationController.cancelReservation);

export default router;

 
