import request from 'supertest';
import app from '../server';
import { connectDatabase, disconnectDatabase, pool } from '../config/database';

describe('BiteBuddy CRM Integration Tests', () => {
  let sessionCode = '';
  let memberId = '';
  let adminToken = '';
  const testEmail = `staff_${Date.now()}@bitebuddy.com`;

  beforeAll(async () => {
    // Set node environment to test explicitly
    process.env.NODE_ENV = 'test';
    // Establish database connection
    await connectDatabase();

    // Clean up testing tables to ensure a clean state
    await pool.query('DELETE FROM session_members');
    await pool.query('DELETE FROM table_sessions');
    await pool.query('DELETE FROM waiting_queue');
    await pool.query("DELETE FROM staff WHERE email = 'admin-test@bitebuddy.com' OR email LIKE 'staff_%'");

    // Get a valid restaurant ID
    const restRes = await pool.query('SELECT id FROM restaurants LIMIT 1');
    const restaurantId = restRes.rows[0]?.id;

    if (restaurantId) {
      // Seed test admin
      const bcrypt = require('bcryptjs');
      const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
      await pool.query(
        `INSERT INTO staff (id, restaurant_id, full_name, email, password_hash, role, is_active, employee_id) 
         VALUES ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', $1, 'Test Admin', 'admin-test@bitebuddy.com', $2, 'Admin', true, 'EMP-TESTADMIN') 
         ON CONFLICT (email) DO NOTHING`,
        [restaurantId, adminPasswordHash]
      );

      // Authenticate to get admin token
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'admin-test@bitebuddy.com',
          password: 'Admin@123',
        });
      adminToken = loginRes.body?.data?.accessToken || '';
    }
  });

  afterAll(async () => {
    // Clean up connections gracefully
    await disconnectDatabase();
    await pool.end();
  });

  // Test 1: Health Check
  test('GET /health - should return 200 and status ok', async () => {
    const res = await request(app)
      .get('/health')
      .expect(200);

    expect(res.body).toHaveProperty('status', 'ok');
    expect(res.body).toHaveProperty('timestamp');
  });

  // Test 1b: GET /api/v1/menu
  test('GET /api/v1/menu - should return 200 and list items', async () => {
    const res = await request(app)
      .get('/api/v1/menu')
      .expect(200);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('data');
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  // Test 1c: GET /api/v1/auth
  test('GET /api/v1/auth - should return 200 and auth services endpoints metadata', async () => {
    const res = await request(app)
      .get('/api/v1/auth')
      .expect(200);

    expect(res.body).toHaveProperty('message', 'BiteBuddy Auth Services');
    expect(res.body).toHaveProperty('endpoints');
  });

  // Test 1d: GET /api/v1/staff
  test('GET /api/v1/staff - should return 200 and list staff members', async () => {
    const res = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('data');
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  // Test 2: Staff Registration Validation
  test('POST /api/v1/auth/register - should create new staff member', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: testEmail,
        password: 'Password@123',
        full_name: 'Test Staff',
        role: 'Waiter',
      })
      .expect(201);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body.data).toHaveProperty('accessToken');
    expect(res.body.data.user).toHaveProperty('email', testEmail);
  });

  // Test 3: Staff Login Validation
  test('POST /api/v1/auth/login - should authenticate staff and return token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: testEmail,
        password: 'Password@123',
      })
      .expect(200);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body.data).toHaveProperty('accessToken');
  });

  // Test 4: Create QR Table Booking Session
  test('POST /api/v1/sessions/create - should create table session', async () => {
    const res = await request(app)
      .post('/api/v1/sessions/create')
      .send({
        tableNumber: 4,
        phoneNumber: '+91-9876543210',
        guestName: 'Diner Host',
        partySize: 4,
      })
      .expect(201);

    expect(res.body).toHaveProperty('session');
    expect(res.body.session).toHaveProperty('session_code');
    expect(res.body.session).toHaveProperty('id');
    expect(res.body).toHaveProperty('hostMember');
    
    sessionCode = res.body.session.session_code;
  });

  // Test 5: Join Active Session
  test('POST /api/v1/sessions/:sessionCode/join - should join guest to session', async () => {
    const res = await request(app)
      .post(`/api/v1/sessions/${sessionCode}/join`)
      .send({
        memberName: 'Diner Friend',
      })
      .expect(201);

    expect(res.body).toHaveProperty('member');
    expect(res.body.member).toHaveProperty('member_id');
    memberId = res.body.member.member_id;
  });

  // Test 6: Sync/Update Member Active Cart
  test('PUT /api/v1/sessions/:sessionCode/members/:memberId/cart - should update member cart', async () => {
    const res = await request(app)
      .put(`/api/v1/sessions/${sessionCode}/members/${memberId}/cart`)
      .send({
        cartItems: [
          {
            menu_item_id: '00000000-0000-0000-0000-000000000101',
            name: 'Paneer Butter Masala',
            price: 250,
            quantity: 2,
          },
        ],
      })
      .expect(200);

    expect(res.body).toHaveProperty('success', true);
  });

  // Test 7: Complete Session
  test('PUT /api/v1/sessions/:sessionCode/complete - should mark session completed', async () => {
    const res = await request(app)
      .put(`/api/v1/sessions/${sessionCode}/complete`)
      .expect(200);

    expect(res.body).toHaveProperty('status', 'completed');
  });

  // Test 8: Lobby Queue & Waitlist Integration
  describe('Lobby Queue & Auto-Seating Systems', () => {
    let queueIdA = '';
    let table5SessionCode = '';

    beforeAll(async () => {
      // Temporarily deactivate physical tables to simulate occupied restaurant
      await pool.query('UPDATE tables SET is_active = false');
    });

    afterAll(async () => {
      // Restore physical tables to active state
      await pool.query('UPDATE tables SET is_active = true');
    });

    test('POST /api/v1/queue/join - should place guest in waiting queue when no tables are free', async () => {
      const res = await request(app)
        .post('/api/v1/queue/join')
        .send({
          phoneNumber: '+91-9999999999',
          guestName: 'Waitlisted Guest A',
          partySize: 4
        })
        .expect(201);

      expect(res.body).toHaveProperty('status', 'waiting');
      expect(res.body).toHaveProperty('queueId');
      expect(res.body).toHaveProperty('position', 1);

      queueIdA = res.body.queueId;
    });

    test('POST /api/v1/queue/join - should place second guest at position 2', async () => {
      const res = await request(app)
        .post('/api/v1/queue/join')
        .send({
          phoneNumber: '+91-8888888888',
          guestName: 'Waitlisted Guest B',
          partySize: 2
        })
        .expect(201);

      expect(res.body).toHaveProperty('status', 'waiting');
      expect(res.body).toHaveProperty('position', 2);
    });

    test('GET /api/v1/queue/list - should return waitlisted guests in order', async () => {
      const res = await request(app)
        .get('/api/v1/queue/list')
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(2);
      expect(res.body[0]).toHaveProperty('guest_name', 'Waitlisted Guest A');
      expect(res.body[1]).toHaveProperty('guest_name', 'Waitlisted Guest B');
    });

    test('Auto-Seating Trigger - completing a session should auto-seat first matching guest in queue', async () => {
      // 1. Re-activate Table 5 (capacity 6)
      await pool.query('UPDATE tables SET is_active = true WHERE table_number = 5');

      // 2. Create active session on Table 5
      const sessionRes = await request(app)
        .post('/api/v1/sessions/create')
        .send({
          tableNumber: 5,
          phoneNumber: '+91-7777777777',
          guestName: 'Table 5 Occupant',
          partySize: 4
        })
        .expect(201);

      table5SessionCode = sessionRes.body.session.session_code;

      // 3. Complete Table 5 session to trigger auto-seating of Waitlisted Guest A (party of 4 <= 6)
      await request(app)
        .put(`/api/v1/sessions/${table5SessionCode}/complete`)
        .expect(200);

      // 4. Verify Waitlisted Guest A is now seated at Table 5
      const statusRes = await request(app)
        .get(`/api/v1/queue/status/${queueIdA}`)
        .expect(200);

      expect(statusRes.body).toHaveProperty('status', 'seated');
      expect(statusRes.body).toHaveProperty('assignedTableNumber', 5);
      expect(statusRes.body).toHaveProperty('sessionCode');
      expect(statusRes.body).toHaveProperty('session');
      expect(statusRes.body).toHaveProperty('hostMember');
    });
  });
});
