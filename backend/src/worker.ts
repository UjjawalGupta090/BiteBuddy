import { processScheduledReminders } from './controllers/review.controller';
import logger from './config/logger';
import dotenv from 'dotenv';

dotenv.config();

logger.info('[WORKER] Background Worker started successfully.');

const runWorker = async () => {
  try {
    logger.info('[WORKER] Running scheduled review reminders check...');
    const count = await processScheduledReminders();
    logger.info(`[WORKER] Review reminders check completed. Dispatched: ${count}`);
  } catch (error) {
    logger.error('[WORKER] Error running review reminders background check:', error);
  }
};

// Execute immediately on startup
runWorker();

// Execute every 5 minutes (300,000 milliseconds)
const INTERVAL_TIME = 5 * 60 * 1000;
setInterval(runWorker, INTERVAL_TIME);
