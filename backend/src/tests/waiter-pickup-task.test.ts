import request from 'supertest';
import app from '../server';
import { connectDatabase, disconnectDatabase, pool } from '../config/database';

describe('Waiter Pickup Tasks Queue Integration Tests', () => {
  let restaurantId = '';
  let waiterId = '';
  let waiterToken = '';
  let waiterEmail = '';
  let menuItemId: string | null = null;
  let tableId = '';
  let sessionId = '';
  let customerId = '';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await connectDatabase();

    // Cleanup and isolate
    await pool.query("UPDATE table_sessions SET status = 'completed'");
    await pool.query("DELETE FROM waiter_pickup_tasks");
    await pool.query("DELETE FROM staff WHERE email LIKE 'waiter_pickup_task_%'");
    await pool.query("UPDATE staff SET is_active = false WHERE role = 'Waiter'");

    // Get restaurant
    const restRes = await pool.query('SELECT id FROM restaurants LIMIT 1');
    restaurantId = restRes.rows[0]?.id;
    if (!restaurantId) throw new Error('No restaurant found');

    // Get customer
    const custRes = await pool.query('SELECT id FROM customers LIMIT 1');
    customerId = custRes.rows[0]?.id;
    if (!customerId) throw new Error('No customer found');

    // Get table 1 ID
    const tableRes = await pool.query("SELECT id FROM tables WHERE table_number = '1' LIMIT 1");
    tableId = tableRes.rows[0]?.id;
    if (!tableId) throw new Error('Table 1 not found');

    // Get a menu item to use for order
    const menuRes = await pool.query("SELECT id FROM menu_items LIMIT 1");
    menuItemId = menuRes.rows[0]?.id || null;

    // Create Waiter
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Waiter@123', 10);
    waiterEmail = `waiter_pickup_task_${Date.now()}@bitebuddy.com`;
    const empId = `EMP-TASK-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    
    const staffRes = await pool.query(
      `INSERT INTO staff (id, restaurant_id, full_name, email, password_hash, role, is_active, employee_id)
       VALUES (gen_random_uuid(), $1, 'Test Task Waiter', $2, $3, 'Waiter', true, $4)
       RETURNING id`,
      [restaurantId, waiterEmail, hash, empId]
    );
    waiterId = staffRes.rows[0].id;

    // Clock him in
    await pool.query(
      `INSERT INTO staff_attendance (id, staff_id, clock_in) 
       VALUES (gen_random_uuid(), $1, CURRENT_TIMESTAMP)`,
      [waiterId]
    );

    // Login Waiter
    const loginRes = await request(app)
      .post('/api/v1/auth/staff/login')
      .send({ email: waiterEmail, password: 'Waiter@123' })
      .expect(200);
    waiterToken = loginRes.body.data.accessToken;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM waiter_pickup_tasks");
    await pool.query("DELETE FROM staff_attendance WHERE staff_id = $1", [waiterId]);
    await pool.query("DELETE FROM staff WHERE id = $1", [waiterId]);
    await pool.query("UPDATE table_sessions SET status = 'completed'");
    await pool.query("UPDATE staff SET is_active = true WHERE role = 'Waiter'");
    await disconnectDatabase();
    await pool.end();
  });

  test('Should create a task when dine-in order is prepared (ready) by kitchen, and allow waiter to mark/unmark it', async () => {
    // 1. Create a table session for Table 1
    const sessionRes = await request(app)
      .post('/api/v1/sessions/create')
      .send({
        tableNumber: '1',
        phoneNumber: '+919999988888',
        guestName: 'Task Guest',
        partySize: 2
      })
      .expect(201);

    sessionId = sessionRes.body.session.id;
    const assignedWaiterId = sessionRes.body.session.assigned_waiter_id;
    expect(assignedWaiterId).toBe(waiterId);

    // 2. Create order on that session
    const orderRes = await request(app)
      .post('/api/v1/orders')
      .send({
        customer_id: customerId,
        table_id: tableId,
        order_type: 'dine_in',
        channel: 'dine_in',
        session_id: sessionId,
        is_session_order: true,
        items: [
          {
            menu_item_id: menuItemId,
            item_name: 'Test Item',
            unit_price: 200,
            quantity: 1
          }
        ]
      })
      .expect(201);

    const orderId = orderRes.body.order.id;
    expect(orderId).toBeDefined();

    // 3. Mark the order as prepared (ready)
    await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .send({ status: 'ready' })
      .expect(200);

    // 4. Verify a task was automatically created in the database
    const dbTaskRes = await pool.query(
      `SELECT * FROM waiter_pickup_tasks WHERE order_id = $1`,
      [orderId]
    );
    expect(dbTaskRes.rows.length).toBe(1);
    const task = dbTaskRes.rows[0];
    expect(task.status).toBe('pending');
    expect(task.waiter_id).toBe(waiterId);

    // 5. Query tasks queue via GET endpoint
    const queueRes = await request(app)
      .get('/api/v1/admin/waiter/pickup-tasks')
      .set('Authorization', `Bearer ${waiterToken}`)
      .expect(200);
    expect(queueRes.body.success).toBe(true);
    expect(queueRes.body.data.length).toBeGreaterThanOrEqual(1);
    const matchedTask = queueRes.body.data.find((t: any) => t.id === task.id);
    expect(matchedTask).toBeDefined();
    expect(matchedTask.status).toBe('pending');
    expect(matchedTask.order_number).toBeDefined();

    // 6. Waiter marks task as served/completed
    await request(app)
      .patch(`/api/v1/admin/waiter/pickup-tasks/${task.id}`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({ status: 'completed' })
      .expect(200);

    // Verify task and order status in DB
    const dbTaskCompleted = await pool.query(
      `SELECT status FROM waiter_pickup_tasks WHERE id = $1`,
      [task.id]
    );
    expect(dbTaskCompleted.rows[0].status).toBe('completed');

    const dbOrderServed = await pool.query(
      `SELECT status FROM orders WHERE id = $1`,
      [orderId]
    );
    expect(dbOrderServed.rows[0].status).toBe('served');

    // 7. Waiter unmarks task back to pending
    await request(app)
      .patch(`/api/v1/admin/waiter/pickup-tasks/${task.id}`)
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({ status: 'pending' })
      .expect(200);

    // Verify task and order status reverted
    const dbTaskPending = await pool.query(
      `SELECT status FROM waiter_pickup_tasks WHERE id = $1`,
      [task.id]
    );
    expect(dbTaskPending.rows[0].status).toBe('pending');

    const dbOrderReady = await pool.query(
      `SELECT status FROM orders WHERE id = $1`,
      [orderId]
    );
    expect(dbOrderReady.rows[0].status).toBe('ready');
  });
});
