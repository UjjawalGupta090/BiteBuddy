import { Router } from 'express';
import { authenticate, optionalAuth } from '../middleware/auth.middleware';
import * as complaintController from '../controllers/complaint.controller';

const router = Router();

// Endpoints
router.post('/', optionalAuth, complaintController.createComplaint);
router.get('/', authenticate, complaintController.listCustomerComplaints);
router.get('/admin', authenticate, complaintController.getPendingComplaints); // Admin view of active complaints
router.get('/:id', authenticate, complaintController.getComplaint);
router.patch('/:id', authenticate, complaintController.updateComplaintStatus);

export default router;

 
