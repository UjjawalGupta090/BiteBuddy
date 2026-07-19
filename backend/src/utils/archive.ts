import logger from '../config/logger';

/**
 * Safely migrates an active order and its order items into history archives,
 * then purges the active record in a single transaction-bound operation.
 * @param client Database client or pool connection
 * @param orderId UUID of the order to archive
 */
export const archiveOrder = async (client: any, orderId: string): Promise<void> => {
  try {
    // 1. Fetch the active order details
    const orderResult = await client.query('SELECT * FROM orders WHERE id = $1', [orderId]);
    if (orderResult.rows.length === 0) {
      logger.warn(`Attempted to archive non-existent order: ${orderId}`);
      return;
    }
    const order = orderResult.rows[0];

    // 2. Insert the active order details into order_history
    await client.query(
      `INSERT INTO order_history 
       (id, restaurant_id, reservation_id, table_id, customer_id, order_number, 
        external_order_id, order_type, channel, actor_id, guest_name, guest_phone, 
        status, payment_status, ordered_at, preparing_at, ready_at, served_at, 
        subtotal_amount, tax_amount, total_amount, discount_percent, payment_method, chef_note, 
        session_id, member_id, is_session_order, created_at, updated_at,
        accepted_by_id, prepared_by_id, served_by_id) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32)`,
      [
        order.id,
        order.restaurant_id,
        order.reservation_id,
        order.table_id,
        order.customer_id,
        order.order_number,
        order.external_order_id,
        order.order_type,
        order.channel,
        order.actor_id,
        order.guest_name,
        order.guest_phone,
        order.status,
        order.payment_status,
        order.ordered_at,
        order.preparing_at,
        order.ready_at,
        order.served_at,
        order.subtotal_amount,
        order.tax_amount,
        order.total_amount,
        order.discount_percent,
        order.payment_method,
        order.chef_note,
        order.session_id,
        order.member_id,
        order.is_session_order,
        order.created_at,
        order.updated_at,
        order.accepted_by_id,
        order.prepared_by_id,
        order.served_by_id
      ]
    );

    // 3. Fetch corresponding active items
    const itemsResult = await client.query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
    for (const item of itemsResult.rows) {
      // Insert item into order_item_history
      await client.query(
        `INSERT INTO order_item_history 
         (id, order_id, menu_item_id, item_name, quantity, unit_price, line_total, 
          customisations_json, chef_note, item_status, created_at) 
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          item.id,
          item.order_id,
          item.menu_item_id,
          item.item_name,
          item.quantity,
          item.unit_price,
          item.line_total,
          item.customisations_json,
          item.chef_note,
          item.item_status,
          item.created_at
        ]
      );
    }

    // 4. Delete the active record (triggers cascade delete on order_items table)
    await client.query('DELETE FROM orders WHERE id = $1', [orderId]);
    logger.info(`✓ Successfully archived order to history: ${order.order_number}`);
  } catch (error) {
    logger.error(`Error archiving order ${orderId}:`, error);
    throw error; // Re-throw to propagate transaction rollback
  }
};
