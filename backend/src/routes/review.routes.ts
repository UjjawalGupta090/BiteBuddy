import { Router } from 'express';
import { optionalAuth } from '../middleware/auth.middleware';
import * as reviewController from '../controllers/review.controller';

const router = Router();

// Submit review
router.post('/', optionalAuth, reviewController.submitReview);

// Get review by order ID
router.get('/order/:orderId', optionalAuth, reviewController.getReviewForOrder);

// Validate tokenised review link
router.get('/link/:token', reviewController.validateTokenizedReviewLink);

// Manual trigger for testing/cron reminders
router.post('/process-reminders', async (_req, res) => {
  try {
    const processed = await reviewController.processScheduledReminders();
    res.json({ success: true, message: `Processed ${processed} reminders successfully.` });
  } catch (error: any) {
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to process reminders' } });
  }
});

export default router;

 
