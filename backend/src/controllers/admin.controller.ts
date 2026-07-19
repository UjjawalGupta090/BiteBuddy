import { Request, Response } from 'express';
import { pool } from '../config/database';
import logger from '../config/logger';
import { archiveOrder } from '../utils/archive';
import { emitStaffPing } from '../websocket/order-tracking.ws';
import { createWaiterPickupTaskIfDineIn } from '../utils/waiterTask';

// Get dashboard statistics
export const getDashboardStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    // Total customers
    const customersResult = await pool.query('SELECT COUNT(*) as count FROM customers');
    const totalCustomers = parseInt(customersResult.rows[0].count);

    // Dynamic stats aggregation combining legacy data and new transactional orders
    const statsResult = await pool.query(`
      WITH legacy_stats AS (
        SELECT 
          COALESCE(SUM(total_spend_amount), 0) - 
          COALESCE((
            SELECT SUM(total_amount) FROM (
              SELECT customer_id, total_amount FROM orders WHERE customer_id IS NOT NULL
              UNION ALL
              SELECT customer_id, total_amount FROM order_history WHERE customer_id IS NOT NULL
            ) o
            WHERE o.customer_id IN (SELECT id FROM customers WHERE legacy_customer_id IS NOT NULL)
          ), 0) as legacy_spend,
          COALESCE(SUM(visit_count), 0) - 
          COALESCE((
            SELECT COUNT(*) FROM (
              SELECT customer_id FROM orders WHERE customer_id IS NOT NULL
              UNION ALL
              SELECT customer_id FROM order_history WHERE customer_id IS NOT NULL
            ) o
            WHERE o.customer_id IN (SELECT id FROM customers WHERE legacy_customer_id IS NOT NULL)
          ), 0) as legacy_visits
        FROM customers
        WHERE legacy_customer_id IS NOT NULL
      ),
      new_paid_stats AS (
        SELECT COALESCE(SUM(total_amount), 0) as new_paid_spend
        FROM (
          SELECT total_amount, payment_status FROM orders
          UNION ALL
          SELECT total_amount, payment_status FROM order_history
        ) combined
        WHERE payment_status = $1
      ),
      new_orders AS (
        SELECT COUNT(*)::int as new_order_count
        FROM (
          SELECT id FROM orders
          UNION ALL
          SELECT id FROM order_history
        ) combined
      )
      SELECT 
        (legacy_spend + new_paid_spend)::numeric as total_revenue,
        (legacy_visits + new_order_count)::int as total_orders
      FROM legacy_stats, new_paid_stats, new_orders
    `, ['paid']);

    const totalRevenue = parseFloat(statsResult.rows[0].total_revenue);
    const totalOrders = parseInt(statsResult.rows[0].total_orders);

    // Average order value
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

    // Today's orders (combined active and historical)
    const todayOrdersResult = await pool.query(`
      SELECT COUNT(*)::int as count 
      FROM (
        SELECT ordered_at FROM orders
        UNION ALL
        SELECT ordered_at FROM order_history
      ) combined
      WHERE DATE(ordered_at) = CURRENT_DATE
    `);
    const todayOrders = parseInt(todayOrdersResult.rows[0].count);

    // Active reservations
    const reservationsResult = await pool.query(
      `SELECT COUNT(*) as count FROM reservations 
       WHERE status = 'confirmed' AND booked_for >= CURRENT_DATE`
    );
    const activeReservations = parseInt(reservationsResult.rows[0].count);

    // Average rating
    const ratingResult = await pool.query(
      'SELECT AVG(overall_stars) as avg FROM reviews'
    );
    const avgRating = parseFloat(ratingResult.rows[0].avg) || 0;

    // New customers today
    const newCustomersResult = await pool.query(
      `SELECT COUNT(*) as count FROM customers 
       WHERE DATE(created_at) = CURRENT_DATE`
    );
    const newCustomersToday = parseInt(newCustomersResult.rows[0].count);

    // Active sessions
    const activeSessionsResult = await pool.query(
      `SELECT COUNT(*) as count FROM table_sessions 
       WHERE status = 'active'`
    );
    const activeSessions = parseInt(activeSessionsResult.rows[0].count);

    // Waiting queue count
    const waitingQueueResult = await pool.query(
      `SELECT COUNT(*) as count FROM waiting_queue 
       WHERE status = 'waiting'`
    );
    const waitingQueue = parseInt(waitingQueueResult.rows[0].count);

    res.json({
      success: true,
      data: {
        totalCustomers,
        totalOrders,
        totalRevenue,
        avgOrderValue,
        todayOrders,
        activeReservations,
        avgRating,
        newCustomersToday,
        activeSessions,
        waitingQueue,
      },
    });
  } catch (error) {
    logger.error('Error fetching dashboard stats:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch dashboard stats' } });
  }
};

// Get revenue trend (last 6 months)
export const getRevenueTrend = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', ordered_at), 'Mon') as month,
        COALESCE(SUM(total_amount), 0) as revenue
      FROM (
        SELECT ordered_at, total_amount, payment_status FROM orders
        UNION ALL
        SELECT ordered_at, total_amount, payment_status FROM order_history
      ) combined
      WHERE ordered_at >= CURRENT_DATE - INTERVAL '6 months'
        AND payment_status = 'paid'
      GROUP BY DATE_TRUNC('month', ordered_at)
      ORDER BY DATE_TRUNC('month', ordered_at)
    `);

    res.json({ success: true, data: result.rows });
  } catch (error) {
    logger.error('Error fetching revenue trend:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch revenue trend' } });
  }
};

// Get weekly orders
export const getWeeklyOrders = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(`
      SELECT 
        TO_CHAR(ordered_at, 'Dy') as day,
        COUNT(*)::int as orders
      FROM (
        SELECT ordered_at FROM orders
        UNION ALL
        SELECT ordered_at FROM order_history
      ) combined
      WHERE ordered_at >= CURRENT_DATE - INTERVAL '7 days'
      GROUP BY TO_CHAR(ordered_at, 'Dy'), EXTRACT(DOW FROM ordered_at)
      ORDER BY EXTRACT(DOW FROM ordered_at)
    `);

    res.json({ success: true, data: result.rows });
  } catch (error) {
    logger.error('Error fetching weekly orders:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch weekly orders' } });
  }
};

// Get all orders with filters
export const getAllOrders = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, channel, date, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let whereConditions = [];
    let params: any[] = [];
    let paramIndex = 1;

    if (status) {
      let mappedStatus = String(status);
      if (mappedStatus === 'pending') mappedStatus = 'received';
      else if (mappedStatus === 'accepted') mappedStatus = 'confirmed';
      
      whereConditions.push(`o.status = $${paramIndex++}`);
      params.push(mappedStatus);
    }

    if (channel) {
      const normalizedChannel = String(channel).replace('-', '_');
      whereConditions.push(`(o.channel = $${paramIndex} OR o.order_type = $${paramIndex} OR o.channel = $${paramIndex + 1} OR o.order_type = $${paramIndex + 1})`);
      paramIndex += 2;
      params.push(channel, normalizedChannel);
    }

    if (date) {
      whereConditions.push(`DATE(o.ordered_at) = $${paramIndex++}`);
      params.push(date);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const result = await pool.query(`
      WITH unified_orders AS (
        SELECT 
          id, restaurant_id, reservation_id, table_id, customer_id, order_number, 
          external_order_id, order_type, channel, actor_id, guest_name, guest_phone, 
          status, payment_status, ordered_at, preparing_at, ready_at, served_at, 
          subtotal_amount, tax_amount, total_amount, discount_percent, payment_method, chef_note, 
          session_id, member_id, is_session_order, created_at, updated_at,
          accepted_by_id, prepared_by_id, served_by_id
        FROM orders
        UNION ALL
        SELECT 
          id, restaurant_id, reservation_id, table_id, customer_id, order_number, 
          external_order_id, order_type, channel, actor_id, guest_name, guest_phone, 
          status, payment_status, ordered_at, preparing_at, ready_at, served_at, 
          subtotal_amount, tax_amount, total_amount, discount_percent, payment_method, chef_note, 
          session_id, member_id::varchar, is_session_order, created_at, updated_at,
          accepted_by_id, prepared_by_id, served_by_id
        FROM order_history
      ),
      unified_items AS (
        SELECT id, order_id, menu_item_id, item_name, quantity, unit_price, line_total FROM order_items
        UNION ALL
        SELECT id, order_id, menu_item_id, item_name, quantity, unit_price, line_total FROM order_item_history
      )
      SELECT
        o.*,
        COALESCE(c.full_name, ts.guest_name, sm.member_name, 'Guest') as customer_name,
        COALESCE(c.mobile, ts.phone_number, 'N/A') as customer_mobile,
        ts.guest_name as host_name,
        ts.phone_number as host_phone,
        ts.party_size as party_size,
        ts.table_number as table_number,
        sm.member_name as ordered_by_member,
        c.customer_tier as customer_tier,
        c.visit_count as customer_visit_count,
        sa.full_name as accepted_by_name,
        sp.full_name as prepared_by_name,
        ss.full_name as served_by_name,
        COALESCE(
          json_agg(
            json_build_object(
              'id', oi.id,
              'item_name', oi.item_name,
              'quantity', oi.quantity,
              'unit_price', oi.unit_price,
              'line_total', oi.line_total
            )
          ) FILTER (WHERE oi.id IS NOT NULL),
          '[]'::json
        ) as items
      FROM unified_orders o
      LEFT JOIN customers c ON o.customer_id = c.id
      LEFT JOIN table_sessions ts ON o.session_id = ts.id
      LEFT JOIN session_members sm ON o.member_id = sm.member_id
      LEFT JOIN unified_items oi ON o.id = oi.order_id
      LEFT JOIN staff sa ON o.accepted_by_id = sa.id
      LEFT JOIN staff sp ON o.prepared_by_id = sp.id
      LEFT JOIN staff ss ON o.served_by_id = ss.id
      ${whereClause}
      GROUP BY o.id, o.restaurant_id, o.reservation_id, o.table_id, o.customer_id, o.order_number, o.external_order_id, o.order_type, o.channel, o.actor_id, o.guest_name, o.guest_phone, o.status, o.payment_status, o.ordered_at, o.preparing_at, o.ready_at, o.served_at, o.subtotal_amount, o.tax_amount, o.total_amount, o.discount_percent, o.payment_method, o.chef_note, o.session_id, o.member_id, o.is_session_order, o.created_at, o.updated_at, o.accepted_by_id, o.prepared_by_id, o.served_by_id, c.full_name, c.mobile, ts.guest_name, ts.phone_number, ts.party_size, ts.table_number, sm.member_name, c.customer_tier, c.visit_count, sa.full_name, sp.full_name, ss.full_name
      ORDER BY o.ordered_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `, [...params, limit, offset]);

    const countResult = await pool.query(`
      WITH unified_orders AS (
        SELECT id, status, channel, order_type, ordered_at FROM orders
        UNION ALL
        SELECT id, status, channel, order_type, ordered_at FROM order_history
      )
      SELECT COUNT(DISTINCT o.id) as total
      FROM unified_orders o
      ${whereClause}
    `, params);

    res.json({
      success: true,
      data: result.rows,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: parseInt(countResult.rows[0].total),
      },
    });
  } catch (error) {
    logger.error('Error fetching all orders:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch orders' } });
  }
};

// Get all customers with filters
export const getAllCustomers = async (req: Request, res: Response): Promise<void> => {
  try {
    const { search, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let whereClause = '';
    let params: any[] = [];

    if (search) {
      whereClause = `WHERE c.full_name ILIKE $1 OR c.email ILIKE $1 OR c.mobile ILIKE $1`;
      params.push(`%${search}%`);
    }

    const result = await pool.query(`
      SELECT 
        c.id,
        c.customer_number,
        c.full_name,
        c.email,
        c.mobile,
        c.city,
        c.customer_segment,
        c.customer_tier,
        c.lifecycle_stage,
        c.status,
        c.created_at,
        (COALESCE(c.visit_count, 0) + COUNT(DISTINCT o.id))::integer as order_count,
        (COALESCE(c.visit_count, 0) + COUNT(DISTINCT o.id))::integer as total_orders,
        (COALESCE(c.total_spend_amount, 0) + COALESCE(SUM(o.total_amount), 0)) as total_spent,
        CASE 
          WHEN MAX(o.ordered_at) IS NULL THEN c.last_visit_date
          WHEN c.last_visit_date IS NULL THEN MAX(o.ordered_at)
          WHEN MAX(o.ordered_at) > c.last_visit_date THEN MAX(o.ordered_at)
          ELSE c.last_visit_date
        END as last_order_date
      FROM customers c
      LEFT JOIN orders o ON c.id = o.customer_id
      ${whereClause}
      GROUP BY c.id
      ORDER BY c.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `, [...params, limit, offset]);

    // Get total count
    const countResult = await pool.query(`
      SELECT COUNT(*) as total FROM customers c ${whereClause}
    `, params);

    const totalCount = parseInt(countResult.rows[0].total);
    res.json({
      success: true,
      data: result.rows,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: totalCount,
        totalPages: Math.ceil(totalCount / Number(limit)),
      },
    });
  } catch (error) {
    logger.error('Error fetching customers:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch customers' } });
  }
};

// Get all reservations
export const getAllReservations = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, date, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let whereConditions = [];
    let params: any[] = [];
    let paramIndex = 1;

    if (status) {
      whereConditions.push(`r.status = $${paramIndex++}`);
      params.push(status);
    }
    if (date) {
      whereConditions.push(`DATE(r.booked_for) = $${paramIndex++}`);
      params.push(date);
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

    const result = await pool.query(`
      SELECT 
        r.*,
        c.full_name as customer_name,
        c.mobile as customer_mobile,
        c.email as customer_email,
        rt.table_number
      FROM reservations r
      LEFT JOIN customers c ON r.customer_id = c.id
      LEFT JOIN tables rt ON r.table_id = rt.id
      ${whereClause}
      ORDER BY r.booked_for DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `, [...params, limit, offset]);

    const countResult = await pool.query(`
      SELECT COUNT(*) as total FROM reservations r ${whereClause}
    `, params);

    res.json({
      success: true,
      data: result.rows,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: parseInt(countResult.rows[0].total),
      },
    });
  } catch (error) {
    logger.error('Error fetching reservations:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch reservations' } });
  }
};

// Create bulk order for corporate clients
export const createBulkOrder = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      customer_id,
      customer_name,
      customer_mobile,
      customer_email,
      delivery_address,
      delivery_date,
      delivery_time,
      items,
      special_instructions,
      corporate_name,
    } = req.body;

    // Validate required fields
    if (!items || items.length === 0) {
      res.status(400).json({ success: false, error: { message: 'Items are required' } });
      return;
    }

    // Calculate totals
    const subtotal = items.reduce((sum: number, item: any) => 
      sum + (item.unit_price * item.quantity), 0
    );
    const tax = subtotal * 0.05; // 5% tax
    const total = subtotal + tax;

    // Create or get customer
    let customerId = customer_id;
    if (!customerId && customer_email) {
      const existingCustomer = await pool.query(
        'SELECT id FROM customers WHERE email = $1',
        [customer_email]
      );

      if (existingCustomer.rows.length > 0) {
        customerId = existingCustomer.rows[0].id;
      } else {
        const newCustomer = await pool.query(
          `INSERT INTO customers (full_name, mobile, email) 
           VALUES ($1, $2, $3) RETURNING id`,
          [customer_name, customer_mobile, customer_email]
        );
        customerId = newCustomer.rows[0].id;
      }
    }

    // Create order
    const orderResult = await pool.query(
      `INSERT INTO orders (
        restaurant_id,
        customer_id,
        order_number,
        order_type,
        channel,
        status,
        payment_status,
        subtotal_amount,
        tax_amount,
        total_amount,
        delivery_address,
        chef_note,
        is_bulk_order,
        corporate_name,
        ordered_at,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *`,
      [
        process.env.DEFAULT_RESTAURANT_ID,
        customerId,
        `BULK-${Date.now()}`,
        'delivery',
        'corporate',
        'received',
        'pending',
        subtotal,
        tax,
        total,
        delivery_address,
        `Bulk Order - ${corporate_name || 'Corporate Client'}\nDelivery: ${delivery_date} ${delivery_time}\n${special_instructions || ''}`,
        true,
        corporate_name,
        new Date(),
        new Date(),
      ]
    );

    const order = orderResult.rows[0];

    // Create order items
    for (const item of items) {
      await pool.query(
        `INSERT INTO order_items (
          order_id,
          menu_item_id,
          item_name,
          quantity,
          unit_price,
          line_total
        ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          order.id,
          item.menu_item_id,
          item.item_name,
          item.quantity,
          item.unit_price,
          item.unit_price * item.quantity,
        ]
      );
    }

    logger.info(`Bulk order created: ${order.order_number} for ${corporate_name}`);

    res.status(201).json({
      success: true,
      data: order,
      message: 'Bulk order created successfully',
    });
  } catch (error) {
    logger.error('Error creating bulk order:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to create bulk order' } });
  }
};

// Update order status
export const updateOrderStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, payment_status, discount_percent } = req.body;

    const updateFields: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (status) {
      updateFields.push(`status = $${paramIndex++}`);
      params.push(status);

      // Update timestamps and staff tracking based on status
      if (status === 'preparing') {
        updateFields.push(`preparing_at = CURRENT_TIMESTAMP`);
        if (req.user) {
          updateFields.push(`accepted_by_id = $${paramIndex++}`);
          params.push(req.user.id);
        }
      } else if (status === 'ready') {
        updateFields.push(`ready_at = CURRENT_TIMESTAMP`);
        if (req.user) {
          updateFields.push(`prepared_by_id = $${paramIndex++}`);
          params.push(req.user.id);
        }
      } else if (status === 'served' || status === 'delivered') {
        updateFields.push(`served_at = CURRENT_TIMESTAMP`);
        if (req.user) {
          updateFields.push(`served_by_id = $${paramIndex++}`);
          params.push(req.user.id);
        }
      }
    }

    if (payment_status) {
      updateFields.push(`payment_status = $${paramIndex++}`);
      params.push(payment_status);
    }

    if (discount_percent !== undefined) {
      const discountVal = Number(discount_percent);
      updateFields.push(`discount_percent = $${paramIndex++}`);
      params.push(discountVal);

      // Automatically recalculate total_amount based on subtotal_amount and discount_percent in the DB
      updateFields.push(`total_amount = subtotal_amount * (1 - $${paramIndex++}::numeric / 100)`);
      params.push(discountVal);
    }

    if (updateFields.length === 0) {
      res.status(400).json({ success: false, error: { message: 'No fields to update' } });
      return;
    }

    params.push(id);

    const result = await pool.query(
      `UPDATE orders SET ${updateFields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, error: { message: 'Order not found' } });
      return;
    }

    const order = result.rows[0];

    if (status === 'ready') {
      await createWaiterPickupTaskIfDineIn(order.id);
    }

    // If a standalone order (takeaway or online, meaning session_id is null) is served or completed or delivered, archive it
    if (status && (status === 'served' || status === 'completed' || status === 'delivered') && !order.session_id) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await archiveOrder(client, order.id);
        await client.query('COMMIT');
        logger.info(`✓ Successfully archived standalone order ${order.id} upon status completion by admin`);
      } catch (e) {
        await client.query('ROLLBACK');
        logger.error(`Failed to archive standalone order ${order.id}:`, e);
      } finally {
        client.release();
      }
    }

    res.json({ success: true, data: order });
  } catch (error) {
    logger.error('Error updating order status:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to update order status' } });
  }
};

// Get active sessions with details
export const getActiveSessions = async (_req: Request, res: Response): Promise<void> => {
  try {
    const result = await pool.query(`
      SELECT
        ts.*,
        rt.capacity,
        s.full_name as assigned_waiter_name,
        s.employee_id as assigned_waiter_employee_id,
        (SELECT COUNT(*)::int FROM session_members sm WHERE sm.session_id = ts.id) as member_count,
        (SELECT COUNT(*)::int FROM orders o WHERE o.session_id = ts.id) as order_count,
        COALESCE((SELECT SUM(o.total_amount) FROM orders o WHERE o.session_id = ts.id), 0.00) as total_amount,
        COALESCE((SELECT SUM(o.total_amount) FROM orders o WHERE o.session_id = ts.id AND o.payment_status = 'pending'), 0.00) as pending_payment
      FROM table_sessions ts
      LEFT JOIN tables rt ON ts.table_number = rt.table_number
      LEFT JOIN staff s ON ts.assigned_waiter_id = s.id
      WHERE ts.status = 'active'
      ORDER BY ts.created_at DESC
    `);

    res.json({ success: true, data: result.rows });
  } catch (error) {
    logger.error('Error fetching active sessions:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch active sessions' } });
  }
};

// Get detailed session information
export const getSessionDetails = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;

    // Get session info
    const sessionResult = await pool.query(
      `SELECT ts.*, s.full_name as assigned_waiter_name, s.employee_id as assigned_waiter_employee_id 
       FROM table_sessions ts 
       LEFT JOIN staff s ON ts.assigned_waiter_id = s.id 
       WHERE ts.session_code = $1`,
      [sessionCode]
    );

    if (sessionResult.rows.length === 0) {
      res.status(404).json({ success: false, error: { message: 'Session not found' } });
      return;
    }

    const session = sessionResult.rows[0];

    // Get members
    const membersResult = await pool.query(
      'SELECT * FROM session_members WHERE session_id = $1 ORDER BY joined_at',
      [session.id]
    );

    // Get orders with items
    const ordersResult = await pool.query(`
      SELECT
        o.*,
        COALESCE(
          json_agg(
            json_build_object(
              'id', oi.id,
              'item_name', oi.item_name,
              'quantity', oi.quantity,
              'unit_price', oi.unit_price,
              'line_total', oi.line_total
            )
          ) FILTER (WHERE oi.id IS NOT NULL),
          '[]'
        ) as items
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE o.session_id = $1
      GROUP BY o.id
      ORDER BY o.created_at DESC
    `, [session.id]);

    res.json({
      success: true,
      data: {
        ...session,
        members: membersResult.rows,
        orders: ordersResult.rows,
      },
    });
  } catch (error) {
    logger.error('Error fetching session details:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch session details' } });
  }
};

// End specific session (admin control)
export const endSession = async (req: Request, res: Response): Promise<void> => {
  try {
    const { sessionCode } = req.params;

    const result = await pool.query(
      `UPDATE table_sessions
       SET status = 'completed', completed_at = CURRENT_TIMESTAMP, assigned_waiter_id = NULL
       WHERE session_code = $1 AND status = 'active'
       RETURNING *`,
      [sessionCode]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ success: false, error: { message: 'Active session not found' } });
      return;
    }

    const session = result.rows[0];
    logger.info(`Admin ended session: ${sessionCode}`);

    // Archive all orders associated with this completed session
    const ordersResult = await pool.query('SELECT id FROM orders WHERE session_id = $1', [session.id]);
    if (ordersResult.rows.length > 0) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const row of ordersResult.rows) {
          await archiveOrder(client, row.id);
        }
        await client.query('COMMIT');
        logger.info(`✓ Successfully archived ${ordersResult.rows.length} session orders`);
      } catch (e) {
        await client.query('ROLLBACK');
        logger.error(`Failed to archive orders for session ${session.id}:`, e);
      } finally {
        client.release();
      }
    }

    res.json({ success: true, data: session, message: 'Session ended successfully' });
  } catch (error) {
    logger.error('Error ending session:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to end session' } });
  }
};

// End all active sessions (admin control)
export const endAllSessions = async (_req: Request, res: Response): Promise<void> => {
  try {
    // Retrieve all active sessions before completing them to archive their orders
    const activeSessionsResult = await pool.query("SELECT id, session_code FROM table_sessions WHERE status = 'active'");

    const result = await pool.query(
      `UPDATE table_sessions
       SET status = 'completed', completed_at = CURRENT_TIMESTAMP, assigned_waiter_id = NULL
       WHERE status = 'active'
       RETURNING session_code`
    );

    logger.info(`Admin ended ${result.rows.length} sessions`);

    if (activeSessionsResult.rows.length > 0) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const session of activeSessionsResult.rows) {
          const ordersResult = await client.query('SELECT id FROM orders WHERE session_id = $1', [session.id]);
          for (const order of ordersResult.rows) {
            await archiveOrder(client, order.id);
          }
        }
        await client.query('COMMIT');
        logger.info(`✓ Successfully archived orders for all ended sessions`);
      } catch (e) {
        await client.query('ROLLBACK');
        logger.error(`Failed to archive orders for all ended sessions:`, e);
      } finally {
        client.release();
      }
    }

    res.json({
      success: true,
      data: { count: result.rows.length, sessions: result.rows },
      message: `${result.rows.length} sessions ended successfully`,
    });
  } catch (error) {
    logger.error('Error ending all sessions:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to end all sessions' } });
  }
};

// Send real-time notification ping to staff members
export const pingStaff = async (req: Request, res: Response): Promise<void> => {
  try {
    const { role, message } = req.body;
    if (!role || !message) {
      res.status(400).json({ success: false, error: { message: 'Role and message are required' } });
      return;
    }

    const userId = req.user?.id;
    let senderName = 'Manager';

    if (userId) {
      const userRes = await pool.query('SELECT full_name FROM staff WHERE id = $1', [userId]);
      if (userRes.rows.length > 0) {
        senderName = userRes.rows[0].full_name;
      } else {
        senderName = req.user?.email || 'Manager';
      }
    }

    emitStaffPing(role, message, senderName);

    res.json({ success: true, message: `Ping sent to ${role} staff members successfully` });
  } catch (error) {
    logger.error('Error sending staff ping:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to send staff ping' } });
  }
};

// Get waiter pickup tasks
export const getWaiterPickupTasks = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Unauthorized' } });
      return;
    }

    const waiterId = req.user.id;
    const result = await pool.query(
      `SELECT t.id, t.restaurant_id, t.order_id, t.waiter_id, t.table_number, t.status, t.created_at, t.updated_at,
              o.order_number, o.guest_name, o.guest_phone,
              COALESCE(
                (SELECT json_agg(json_build_object('id', oi.id, 'item_name', oi.item_name, 'quantity', oi.quantity))
                 FROM order_items oi WHERE oi.order_id = t.order_id),
                '[]'::json
              ) as items
       FROM waiter_pickup_tasks t
       JOIN orders o ON t.order_id = o.id
       WHERE t.waiter_id = $1
       ORDER BY t.created_at DESC`,
      [waiterId]
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    logger.error('Error fetching waiter pickup tasks:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch waiter tasks' } });
  }
};

// Update waiter pickup task status (mark and unmark)
export const updateWaiterPickupTask = async (req: Request, res: Response): Promise<void> => {
  try {
    const { taskId } = req.params;
    const { status } = req.body; // pending, completed

    if (status !== 'pending' && status !== 'completed') {
      res.status(400).json({ success: false, error: { message: 'Invalid status. Must be pending or completed' } });
      return;
    }

    const taskRes = await pool.query(
      `SELECT id, order_id, waiter_id, table_number FROM waiter_pickup_tasks WHERE id = $1`,
      [taskId]
    );

    if (taskRes.rows.length === 0) {
      res.status(404).json({ success: false, error: { message: 'Task not found' } });
      return;
    }

    const task = taskRes.rows[0];

    // Update task status
    await pool.query(
      `UPDATE waiter_pickup_tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [status, taskId]
    );

    // If marked as completed, update corresponding order status to 'served'
    // If unmarked (pending), update order status back to 'ready'
    const targetOrderStatus = status === 'completed' ? 'served' : 'ready';
    
    if (status === 'completed') {
      await pool.query(
        `UPDATE orders SET status = 'served', served_at = CURRENT_TIMESTAMP WHERE id = $1`,
        [task.order_id]
      );
    } else {
      await pool.query(
        `UPDATE orders SET status = 'ready' WHERE id = $1`,
        [task.order_id]
      );
    }

    // Notify of order status update
    const orderRes = await pool.query(
      `SELECT id, estimated_delivery_time, actual_delivery_time FROM orders WHERE id = $1`,
      [task.order_id]
    );
    if (orderRes.rows.length > 0) {
      const order = orderRes.rows[0];
      const { emitOrderStatusUpdate } = require('../websocket/order-tracking.ws');
      emitOrderStatusUpdate(
        order.id, 
        targetOrderStatus, 
        order.estimated_delivery_time || undefined, 
        order.actual_delivery_time || undefined
      );
    }

    logger.info(`✓ Waiter pickup task ${taskId} updated to ${status}. Syncing order status to ${targetOrderStatus}.`);

    res.json({ success: true, message: `Task marked as ${status}` });
  } catch (error) {
    logger.error('Error updating waiter pickup task:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to update waiter task' } });
  }
};

 