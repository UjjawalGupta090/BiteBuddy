import { pool } from '../config/database';
import { emitWaiterNotification } from '../websocket/order-tracking.ws';
import logger from '../config/logger';

export async function createWaiterPickupTaskIfDineIn(orderId: string) {
  try {
    // 1. Fetch order details
    const orderRes = await pool.query(
      `SELECT id, order_number, order_type, session_id, restaurant_id, table_id 
       FROM orders WHERE id = $1`,
      [orderId]
    );

    if (orderRes.rows.length === 0) return;
    const order = orderRes.rows[0];

    // Only generate task for dine-in orders with active session
    if (order.order_type !== 'dine_in' || !order.session_id) {
      return;
    }

    // 2. Fetch assigned waiter for the session
    const sessionRes = await pool.query(
      `SELECT assigned_waiter_id, table_number 
       FROM table_sessions WHERE id = $1 AND status = 'active'`,
      [order.session_id]
    );

    if (sessionRes.rows.length === 0) {
      logger.info(`No active session found for session ID ${order.session_id}, skipping waiter task creation.`);
      return;
    }
    
    const session = sessionRes.rows[0];
    const waiterId = session.assigned_waiter_id;
    const tableNumber = session.table_number;

    if (!waiterId) {
      logger.info(`No waiter assigned to table ${tableNumber} for session ${order.session_id}, skipping waiter task creation.`);
      return;
    }

    // 3. Check if a task already exists for this order
    const taskExistsRes = await pool.query(
      `SELECT id FROM waiter_pickup_tasks WHERE order_id = $1`,
      [orderId]
    );

    if (taskExistsRes.rows.length > 0) {
      logger.info(`Waiter pickup task already exists for order ${orderId}, skipping creation.`);
      return;
    }

    // 4. Create waiter pickup task
    await pool.query(
      `INSERT INTO waiter_pickup_tasks (restaurant_id, order_id, waiter_id, table_number, status)
       VALUES ($1, $2, $3, $4, 'pending')`,
      [order.restaurant_id, orderId, waiterId, tableNumber]
    );

    logger.info(`✓ Waiter pickup task created for Waiter ${waiterId} at Table ${tableNumber} for Order ${order.order_number}`);

    // 5. Emit real-time notification to the assigned waiter
    emitWaiterNotification(
      waiterId,
      `🔔 Order #${order.order_number} is prepared for Table ${tableNumber}. Please collect it from the kitchen.`,
      'KDS/Kitchen'
    );
  } catch (error) {
    logger.error('Error creating waiter pickup task:', error);
  }
}
