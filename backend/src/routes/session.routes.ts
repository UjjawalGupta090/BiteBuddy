import { Router } from 'express';
import * as sessionController from '../controllers/session.controller';
import { readLimiter } from '../middleware/rateLimiter.middleware';

const router = Router();

// Session management routes
// GET routes use lenient rate limiter to support frequent polling
router.post('/sessions/create', sessionController.createSession);
router.get('/sessions/:sessionCode', readLimiter, sessionController.getSession);
router.post('/sessions/:sessionCode/join', sessionController.joinSession);
router.post('/sessions/:sessionCode/ring-bell', sessionController.ringSessionBell);
router.get('/sessions/:sessionCode/members', readLimiter, sessionController.getSessionMembers);
router.put('/sessions/:sessionCode/complete', sessionController.completeSession);
router.put('/sessions/:sessionCode/confirm', sessionController.confirmSession);
router.put('/sessions/:sessionCode/cancel-hold', sessionController.cancelSessionHold);
router.put('/sessions/:sessionCode/members/:memberId/cart', sessionController.updateMemberCart);
router.get('/sessions', readLimiter, sessionController.getActiveSessions);

// Restaurant tables
router.get('/tables', readLimiter, sessionController.getRestaurantTables);

export default router;

 
