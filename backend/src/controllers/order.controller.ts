import { Request, Response } from 'express';
import getPrismaClient, { pool } from '../config/database';
import logger from '../config/logger';
import { archiveOrder } from '../utils/archive';
import { emitOrderStatusUpdate } from '../websocket/order-tracking.ws';
import { createWaiterPickupTaskIfDineIn } from '../utils/waiterTask';

const prisma = getPrismaClient();

export const getOrders = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, channel, customer_id, page = 1, limit = 20 } = req.query;
    
    // Build WHERE conditions
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    // Isolate customer's own orders if logged in as a customer, otherwise support query parameter filter
    const currentUser = (req as any).user;
    if (currentUser && currentUser.role === 'customer') {
      conditions.push(`o.customer_id = $${paramIndex++}`);
      params.push(currentUser.id);
    } else if (customer_id) {
      conditions.push(`o.customer_id = $${paramIndex++}`);
      params.push(String(customer_id));
    }

    if (status) {
      // Handle multiple statuses separated by comma
      const statuses = String(status).split(',').map(s => s.trim());
      const statusPlaceholders = statuses.map(() => `$${paramIndex++}`).join(',');
      conditions.push(`o.status IN (${statusPlaceholders})`);
      params.push(...statuses);
    }
    
    if (channel) {
      conditions.push(`o.channel = $${paramIndex++}`);
      params.push(String(channel));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    
    // Add pagination params
    const offset = (Number(page) - 1) * Number(limit);
    params.push(Number(limit), offset);
    const limitClause = `LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;

    // Query with LEFT JOINs to include session-based orders
    const query = `
      SELECT
        o.*,
        COALESCE(c.full_name, ts.guest_name, sm.member_name, 'Guest') as customer_name,
        COALESCE(c.mobile, ts.phone_number, 'N/A') as customer_mobile,
        ts.table_number as session_table_number,
        ts.session_code as session_code,
        sa.full_name as accepted_by_name,
        sp.full_name as prepared_by_name,
        ss.full_name as served_by_name,
        json_agg(
          json_build_object(
            'id', oi.id,
            'menu_item_id', oi.menu_item_id,
            'item_name', oi.item_name,
            'quantity', oi.quantity,
            'unit_price', oi.unit_price,
            'line_total', oi.line_total,
            'customisations_json', oi.customisations_json,
            'chef_note', oi.chef_note,
            'is_instant_addon', oi.is_instant_addon,
            'added_at', oi.added_at,
            'menu_item', json_build_object(
              'name', mi.name,
              'preparation_time', 15
            )
          )
        ) FILTER (WHERE oi.id IS NOT NULL) as items
      FROM orders o
      LEFT JOIN customers c ON o.customer_id = c.id
      LEFT JOIN table_sessions ts ON o.session_id = ts.id
      LEFT JOIN session_members sm ON o.member_id = sm.member_id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN menu_items mi ON oi.menu_item_id = mi.id
      LEFT JOIN staff sa ON o.accepted_by_id = sa.id
      LEFT JOIN staff sp ON o.prepared_by_id = sp.id
      LEFT JOIN staff ss ON o.served_by_id = ss.id
      ${whereClause}
      GROUP BY o.id, c.full_name, c.mobile, ts.guest_name, ts.phone_number, sm.member_name, ts.table_number, ts.session_code, sa.full_name, sp.full_name, ss.full_name
      ORDER BY o.ordered_at DESC
      ${limitClause}
    `;

    const result = await pool.query(query, params);
    
    res.json({ success: true, data: result.rows });
  } catch (error) {
    logger.error('Error fetching orders:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch orders' } });
  }
};

export const getOrder = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const order = await prisma.orders.findUnique({
      where: { id },
      include: { order_items: { include: { menu_items: true } }, customers: true, payments: true },
    });
    if (!order) {
      res.status(404).json({ success: false, error: { message: 'Order not found' } });
      return;
    }

    // Isolate customer's order detail view
    const currentUser = (req as any).user;
    if (currentUser && currentUser.role === 'customer' && order.customer_id !== currentUser.id) {
      res.status(403).json({ success: false, error: { message: 'Forbidden' } });
      return;
    }

    res.json({ success: true, data: order });
  } catch (error) {
    logger.error('Error fetching order:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch order' } });
  }
};

export const createOrder = async (req: Request, res: Response): Promise<void> => {
  try {
    const { 
      customer_id, table_id, order_type, channel, items, chef_note, 
      session_id, member_id, is_session_order, delivery_address, 
      delivery_instructions, delivery_charge, discount_percent 
    } = req.body;

    const subtotal = items.reduce((sum: number, item: any) => sum + (Number(item.unit_price || item.price) * item.quantity), 0);
    const discountAmount = discount_percent ? Number((subtotal * (Number(discount_percent) / 100)).toFixed(2)) : 0;
    const discountedSubtotal = Math.max(0, subtotal - discountAmount);
    
    const deliveryFee = order_type === 'delivery' ? (delivery_charge !== undefined ? Number(delivery_charge) : (subtotal >= 500 ? 0 : 49)) : 0;
    const tax = Number((discountedSubtotal * 0.05).toFixed(2));
    const total = discountedSubtotal + tax + deliveryFee;

    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;

    let guestName = null;
    let guestPhone = null;

    if (session_id) {
      const session = await prisma.table_sessions.findUnique({
        where: { id: session_id }
      });
      if (session) {
        guestPhone = session.phone_number;
        guestName = session.guest_name;
      }
      if (member_id) {
        const member = await prisma.session_members.findUnique({
          where: { member_id }
        });
        if (member && member.member_name) {
          guestName = member.member_name;
        }
      }
    }

    const order = await prisma.orders.create({
      data: {
        restaurant_id: process.env.DEFAULT_RESTAURANT_ID || '210565f1-35b0-40f3-a7e4-b0ebfe3792d3',
        customer_id: customer_id || null,
        table_id: table_id || null,
        order_number: orderNumber,
        order_type,
        channel: channel || (order_type === 'dine_in' ? 'dine_in' : 'online'),
        chef_note,
        status: 'received',
        payment_status: 'pending',
        guest_name: guestName,
        guest_phone: guestPhone,
        ordered_at: new Date(),
        created_at: new Date(),
        session_id: session_id || null,
        member_id: member_id || null,
        is_session_order: is_session_order || false,
        subtotal_amount: subtotal,
        discount_percent: discount_percent ? Number(discount_percent) : 0,
        tax_amount: tax,
        delivery_charge: deliveryFee,
        total_amount: total,
        delivery_address: delivery_address ? (typeof delivery_address === 'object' ? JSON.stringify(delivery_address) : String(delivery_address)) : null,
        delivery_instructions: delivery_instructions || null,
        estimated_delivery_time: order_type === 'delivery' ? new Date(Date.now() + 45 * 60 * 1000) : null,
        is_instant_addon_allowed: true,
        order_items: {
          create: items.map((item: any) => {
            let parsedCustomisations = {};
            if (item.customisations) {
              parsedCustomisations = item.customisations;
            } else if (item.notes) {
              try {
                parsedCustomisations = JSON.parse(item.notes);
              } catch (e) {
                parsedCustomisations = { raw_note: item.notes };
              }
            }
            
            return {
              menu_item_id: item.menu_item_id,
              item_name: item.item_name || item.name,
              quantity: item.quantity,
              unit_price: Number(item.unit_price || item.price),
              line_total: Number(item.unit_price || item.price) * item.quantity,
              customisations_json: parsedCustomisations,
              chef_note: item.chef_note || item.notes || null,
              is_instant_addon: false
            };
          }),
        },
      },
      include: { order_items: true },
    });

    // If online customer, update spending stats
    if (customer_id) {
      await prisma.customers.update({
        where: { id: customer_id },
        data: {
          total_spend_amount: { increment: total },
          visit_count: { increment: 1 },
          last_visit_date: new Date()
        }
      }).catch(err => logger.error('Failed to update customer stats:', err));
    }

    logger.info(`Order created: ${order.id} (${order.order_number})`);
    res.status(201).json({ success: true, order, message: 'Order created successfully' });
  } catch (error) {
    logger.error('Error creating order:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to create order' } });
  }
};

export const payOrder = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const { method, reference_id } = req.body;

    const order = await prisma.orders.findUnique({ where: { id } });
    if (!order) {
      res.status(404).json({ success: false, error: { message: 'Order not found' } });
      return;
    }

    // Update order status to confirmed and payment to paid
    const updatedOrder = await prisma.orders.update({
      where: { id },
      data: {
        payment_status: 'paid',
        status: 'confirmed',
        payment_method: method || 'online',
        updated_at: new Date()
      }
    });

    // Create payment entry
    const paymentNumber = `PAY-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
    await prisma.payments.create({
      data: {
        restaurant_id: order.restaurant_id,
        order_id: order.id,
        customer_id: order.customer_id,
        payment_number: paymentNumber,
        amount: order.total_amount,
        method: method || 'online',
        reference_id: reference_id || null,
        status: 'completed',
        completed_at: new Date(),
        initiated_at: new Date()
      }
    });

    // Emit live updates
    emitOrderStatusUpdate(order.id, 'confirmed', order.estimated_delivery_time || undefined);

    res.json({ success: true, data: updatedOrder, message: 'Payment successful, order confirmed' });
  } catch (error) {
    logger.error('Error processing order payment:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to process payment' } });
  }
};

export const addInstantAddon = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const { items } = req.body;

    const order = await prisma.orders.findUnique({ where: { id } });
    if (!order) {
      res.status(404).json({ success: false, error: { message: 'Order not found' } });
      return;
    }

    if (order.status !== 'preparing') {
      res.status(400).json({ success: false, error: { message: 'Instant add-ons are only allowed during the preparation stage' } });
      return;
    }

    if (!order.is_instant_addon_allowed) {
      res.status(400).json({ success: false, error: { message: 'Add-ons are no longer allowed for this order' } });
      return;
    }

    // Add items
    const addedItems = [];
    let addedTotal = 0;

    for (const item of items) {
      const lineTotal = Number(item.unit_price || item.price) * item.quantity;
      addedTotal += lineTotal;

      const newItem = await prisma.order_items.create({
        data: {
          order_id: id,
          menu_item_id: item.menu_item_id,
          item_name: item.item_name || item.name,
          quantity: item.quantity,
          unit_price: Number(item.unit_price || item.price),
          line_total: lineTotal,
          is_instant_addon: true,
          added_at: new Date(),
          chef_note: item.chef_note || null
        }
      });
      addedItems.push(newItem);
    }

    // Recalculate order totals (add to subtotal, update tax, update total)
    const newSubtotal = Number(order.subtotal_amount) + addedTotal;
    const newTax = Number((newSubtotal * 0.05).toFixed(2));
    const newTotal = newSubtotal + newTax + Number(order.delivery_charge);

    const updatedOrder = await prisma.orders.update({
      where: { id },
      data: {
        subtotal_amount: newSubtotal,
        tax_amount: newTax,
        total_amount: newTotal,
        updated_at: new Date()
      },
      include: { order_items: true }
    });

    // Notify kitchen / front of update
    emitOrderStatusUpdate(order.id, 'preparing', order.estimated_delivery_time || undefined);

    res.json({ success: true, data: updatedOrder, addedItems, message: 'Instant items added successfully' });
  } catch (error) {
    logger.error('Error adding instant add-ons:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to add items' } });
  }
};

export const updateOrderStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const { status } = req.body;
    
    const updateData: any = { status };
    if (status === 'preparing') {
      updateData.preparing_at = new Date();
      if (req.user) {
        updateData.accepted_by_id = req.user.id;
      }
    } else if (status === 'ready') {
      updateData.ready_at = new Date();
      if (req.user) {
        updateData.prepared_by_id = req.user.id;
      }
    } else if (status === 'served' || status === 'delivered') {
      updateData.served_at = new Date();
      updateData.actual_delivery_time = new Date();
      if (req.user) {
        updateData.served_by_id = req.user.id;
      }
    } else if (status === 'out_for_delivery') {
      updateData.is_instant_addon_allowed = false;
    }

    const order = await prisma.orders.update({ where: { id }, data: updateData });
    logger.info(`Order status updated: ${id} -> ${status}`);

    if (status === 'ready') {
      await createWaiterPickupTaskIfDineIn(order.id);
    }

    // Emit live status update to user
    emitOrderStatusUpdate(order.id, status, order.estimated_delivery_time || undefined, order.actual_delivery_time || undefined);

    // If a standalone order (takeaway or online, meaning session_id is null) is served or completed or delivered, archive it
    if ((status === 'served' || status === 'completed' || status === 'delivered') && !order.session_id) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await archiveOrder(client, order.id);
        await client.query('COMMIT');
        logger.info(`✓ Successfully archived standalone order ${order.id} upon status completion`);
      } catch (e) {
        await client.query('ROLLBACK');
        logger.error(`Failed to archive standalone order ${order.id}:`, e);
      } finally {
        client.release();
      }
    }

    res.json({ success: true, data: order, message: 'Order status updated' });
  } catch (error) {
    logger.error('Error updating order status:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to update order status' } });
  }
};

 
