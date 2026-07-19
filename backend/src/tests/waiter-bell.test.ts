import request from 'supertest';
import app from '../server';
import { connectDatabase, disconnectDatabase, pool } from '../config/database';

describe('Waiter Workload Balancing & Virtual Bell Integration Tests', () => {
  let restaurantId = '';
  const waiterEmails = [
    `waiter_balance_a_${Date.now()}@bitebuddy.com`,
    `waiter_balance_b_${Date.now()}@bitebuddy.com`
  ];
  const waiterIds: string[] = [];

  beforeAll(async () => {
    // Set node environment to test explicitly
    process.env.NODE_ENV = 'test';
    // Establish database connection
    await connectDatabase();

    // Clean up active sessions to have a clean slate
    await pool.query("UPDATE table_sessions SET status = 'completed'");
    await pool.query("DELETE FROM staff WHERE email LIKE 'waiter_balance_%'");
    // Temporarily deactivate other waiters to isolate our workload tests
    await pool.query("UPDATE staff SET is_active = false WHERE role = 'Waiter' AND email NOT LIKE 'waiter_balance_%'");

    // Get restaurant ID
    const restRes = await pool.query('SELECT id FROM restaurants LIMIT 1');
    restaurantId = restRes.rows[0]?.id;

    if (!restaurantId) {
      throw new Error('No restaurant found in DB to associate test waiters with');
    }

    // Seed 2 clocked-in waiters
    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Waiter@123', 10);
    
    for (const email of waiterEmails) {
      const empId = `EMP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
      const staffRes = await pool.query(
        `INSERT INTO staff (id, restaurant_id, full_name, email, password_hash, role, is_active, employee_id)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, 'Waiter', true, $5)
         RETURNING id`,
        [restaurantId, `Test Waiter ${email.split('@')[0].slice(-1).toUpperCase()}`, email, hash, empId]
      );
      const wId = staffRes.rows[0].id;
      waiterIds.push(wId);

      // Clock them in
      await pool.query(
        `INSERT INTO staff_attendance (id, staff_id, clock_in) 
         VALUES (gen_random_uuid(), $1, CURRENT_TIMESTAMP)`,
        [wId]
      );
    }
  });

  afterAll(async () => {
    // Cleanup temporary test staff and attendance records
    await pool.query("DELETE FROM staff_attendance WHERE staff_id = ANY($1)", [waiterIds]);
    await pool.query("DELETE FROM staff WHERE id = ANY($1)", [waiterIds]);
    await pool.query("UPDATE table_sessions SET status = 'completed'");
    // Restore other waiters to active status
    await pool.query("UPDATE staff SET is_active = true WHERE role = 'Waiter'");
    // Clean up connections gracefully
    await disconnectDatabase();
    await pool.end();
  });

  // 1. Verify Load-Balanced Waiter Assignment (Even distribution)
  test('POST /api/v1/sessions/create - should distribute sessions evenly among clocked-in waiters', async () => {
    // Create 1st session
    const res1 = await request(app)
      .post('/api/v1/sessions/create')
      .send({
        tableNumber: 1,
        phoneNumber: '+91-9999999999',
        guestName: 'Guest 1',
        partySize: 2
      })
      .expect(201);

    const firstWaiterId = res1.body.session.assigned_waiter_id;
    expect(waiterIds).toContain(firstWaiterId);

    // Create 2nd session - should go to the OTHER waiter since they have 0 active sessions vs 1st waiter having 1
    const res2 = await request(app)
      .post('/api/v1/sessions/create')
      .send({
        tableNumber: 2,
        phoneNumber: '+91-8888888888',
        guestName: 'Guest 2',
        partySize: 2
      })
      .expect(201);

    const secondWaiterId = res2.body.session.assigned_waiter_id;
    expect(waiterIds).toContain(secondWaiterId);
    expect(secondWaiterId).not.toBe(firstWaiterId);
  });

  // 2. Verify strict assignment constraints (max 5 active sessions per waiter)
  test('POST /api/v1/sessions/create - should block session creation once all waiters are at maximum capacity (5 tables each)', async () => {
    // Waiters currently have 1 active session each. Let's create more sessions to exhaust both waiters.
    // Waiter A: needs 4 more sessions (total 5).
    // Waiter B: needs 4 more sessions (total 5).
    // Total sessions to create: 8 more.
    const tablesToBook = [
      { num: 4, size: 3 },
      { num: 5, size: 3 },
      { num: 6, size: 3 },
      { num: 7, size: 2 },
      { num: 8, size: 3 },
      { num: 9, size: 2 },
      { num: 11, size: 3 },
      { num: 3, size: 5 }
    ];

    for (const tbl of tablesToBook) {
      await request(app)
        .post('/api/v1/sessions/create')
        .send({
          tableNumber: tbl.num,
          phoneNumber: '+91-7777777777',
          guestName: `Guest TBL-${tbl.num}`,
          partySize: tbl.size
        })
        .expect(201);
    }

    // Now both waiters must be at 5 active sessions. Let's try to create a 11th active session.
    // Table 10 (capacity 8)
    const resFail = await request(app)
      .post('/api/v1/sessions/create')
      .send({
        tableNumber: 10,
        phoneNumber: '+91-6666666666',
        guestName: 'Exhausted Diner',
        partySize: 7
      })
      .expect(400);

    expect(resFail.body).toHaveProperty('error');
    expect(resFail.body.error).toContain('maximum capacity');
  });

  // 3. Verify Virtual Bell calling
  test('POST /api/v1/sessions/:sessionCode/ring-bell - should call assigned waiter successfully', async () => {
    // Fetch one active session we just created
    const activeSessionRes = await pool.query(
      "SELECT session_code FROM table_sessions WHERE status = 'active' LIMIT 1"
    );
    const sessionCode = activeSessionRes.rows[0].session_code;

    const res = await request(app)
      .post(`/api/v1/sessions/${sessionCode}/ring-bell`)
      .send({
        memberId: 'host-member-id' // mock or blank is fine
      })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.message).toContain('notified successfully');
  });
});
