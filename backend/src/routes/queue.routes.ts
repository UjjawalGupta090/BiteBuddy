import { Router } from 'express';
import * as queueController from '../controllers/queue.controller';

const router = Router();

router.post('/join', queueController.joinQueue);
router.get('/status/:id', queueController.getQueueStatus);
router.get('/list', queueController.getQueueList);
router.put('/cancel/:id', queueController.cancelQueue);
router.put('/seat/:id', queueController.seatQueueEntry);

export default router;

 
