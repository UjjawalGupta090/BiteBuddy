import { Server, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import logger from '../config/logger';

let io: Server;

export function initWebSocket(server: HttpServer) {
  io = new Server(server, {
    cors: {
      origin: process.env.CORS_ORIGIN?.split(',') || '*',
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  const orderNS = io.of('/order-tracking');

  orderNS.on('connection', (socket: Socket) => {
    logger.info(`WebSocket client connected: ${socket.id}`);

    // Join order room
    socket.on('subscribe:order', (orderId: string) => {
      logger.info(`Client ${socket.id} subscribed to order: ${orderId}`);
      socket.join(`order:${orderId}`);
    });

    // Leave order room
    socket.on('unsubscribe:order', (orderId: string) => {
      logger.info(`Client ${socket.id} unsubscribed from order: ${orderId}`);
      socket.leave(`order:${orderId}`);
    });

    socket.on('disconnect', () => {
      logger.info(`WebSocket client disconnected: ${socket.id}`);
    });
  });

  const notificationsNS = io.of('/notifications');

  notificationsNS.on('connection', (socket: Socket) => {
    logger.info(`Notification websocket client connected: ${socket.id}`);

    // Register staff to designated rooms
    socket.on('register:staff', (data: any) => {
      let role = '';
      let staffId = '';
      if (typeof data === 'string') {
        role = data;
      } else if (data && typeof data === 'object') {
        role = data.role;
        staffId = data.staffId;
      }

      logger.info(`Staff socket ${socket.id} registered for role: ${role}, staffId: ${staffId}`);
      socket.join('role:all');
      if (role) {
        socket.join(`role:${role}`);
      }
      if (staffId) {
        socket.join(`staff:${staffId}`);
      }
    });

    socket.on('disconnect', () => {
      logger.info(`Notification websocket client disconnected: ${socket.id}`);
    });
  });

  logger.info('✓ Socket.io server initialized with namespaces /order-tracking and /notifications');
  return io;
}

export function emitOrderStatusUpdate(orderId: string, status: string, estimatedDeliveryTime?: Date, actualDeliveryTime?: Date) {
  if (!io) {
    logger.warn('Socket.io server not initialized; cannot emit order status update.');
    return;
  }

  logger.info(`Broadcasting status update for order ${orderId} -> ${status}`);
  io.of('/order-tracking').to(`order:${orderId}`).emit('order:status', {
    order_id: orderId,
    status,
    estimated_delivery_time: estimatedDeliveryTime ? estimatedDeliveryTime.toISOString() : null,
    actual_delivery_time: actualDeliveryTime ? actualDeliveryTime.toISOString() : null,
    updated_at: new Date().toISOString()
  });
}

export function emitStaffPing(role: string, message: string, sender: string) {
  if (!io) {
    logger.warn('Socket.io server not initialized; cannot emit staff ping.');
    return;
  }

  const targetRoom = role === 'all' ? 'role:all' : `role:${role}`;
  logger.info(`Broadcasting staff ping to ${targetRoom} from ${sender}: ${message}`);

  io.of('/notifications').to(targetRoom).emit('staff:ping', {
    id: `ping-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    role,
    message,
    sender,
    timestamp: new Date().toISOString()
  });
}

export function emitWaiterNotification(waiterId: string, message: string, sender: string) {
  if (!io) {
    logger.warn('Socket.io server not initialized; cannot emit waiter notification.');
    return;
  }

  logger.info(`Sending waiter notification to staff:${waiterId} from ${sender}: ${message}`);

  io.of('/notifications').to(`staff:${waiterId}`).emit('staff:ping', {
    id: `ping-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    message,
    sender,
    timestamp: new Date().toISOString()
  });
}


