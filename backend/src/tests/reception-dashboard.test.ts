import request from 'supertest';
import app from '../server';
import { connectDatabase, disconnectDatabase, pool } from '../config/database';

describe('Reception Dashboard Reservations Access integration tests', () => {
  let restaurantId = '';
  let receptionToken = '';
  let waiterToken = '';
  let receptionId = '';
  let waiterId = '';

  beforeAll(async () => {
    // Set environment to test explicitly
    process.env.NODE_ENV = 'test';
    await connectDatabase();

    // Get restaurant
    const restRes = await pool.query('SELECT id FROM restaurants LIMIT 1');
    restaurantId = restRes.rows[0]?.id;

    if (!restaurantId) {
      throw new Error('No restaurant found in DB');
    }

    // Clean up any old test users
    await pool.query("DELETE FROM staff WHERE email LIKE 'test_reception_dash_%'");

    const bcrypt = require('bcryptjs');
    const hash = await bcrypt.hash('Staff@123', 10);

    // Create a Reception staff member
    const receptionEmail = `test_reception_dash_r_${Date.now()}@bitebuddy.com`;
    const recEmpId = `EMP-REC-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const recRes = await pool.query(
      `INSERT INTO staff (id, restaurant_id, full_name, email, password_hash, role, is_active, employee_id)
       VALUES (gen_random_uuid(), $1, 'Test Receptionist', $2, $3, 'Reception', true, $4)
       RETURNING id`,
      [restaurantId, receptionEmail, hash, recEmpId]
    );
    receptionId = recRes.rows[0].id;

    // Create a Waiter staff member
    const waiterEmail = `test_reception_dash_w_${Date.now()}@bitebuddy.com`;
    const waitEmpId = `EMP-WAIT-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const waitRes = await pool.query(
      `INSERT INTO staff (id, restaurant_id, full_name, email, password_hash, role, is_active, employee_id)
       VALUES (gen_random_uuid(), $1, 'Test Waiter', $2, $3, 'Waiter', true, $4)
       RETURNING id`,
      [restaurantId, waiterEmail, hash, waitEmpId]
    );
    waiterId = waitRes.rows[0].id;

    // Login Receptionist to get token
    const loginRec = await request(app)
      .post('/api/v1/auth/staff/login')
      .send({ email: receptionEmail, password: 'Staff@123' })
      .expect(200);
    receptionToken = loginRec.body.data.accessToken;

    // Login Waiter to get token
    const loginWait = await request(app)
      .post('/api/v1/auth/staff/login')
      .send({ email: waiterEmail, password: 'Staff@123' })
      .expect(200);
    waiterToken = loginWait.body.data.accessToken;
  });

  afterAll(async () => {
    // Clean up
    await pool.query("DELETE FROM staff WHERE id IN ($1, $2)", [receptionId, waiterId]);
    await disconnectDatabase();
    await pool.end();
  });

  test('GET /api/v1/admin/reservations - should allow Receptionist to retrieve reservations', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reservations')
      .set('Authorization', `Bearer ${receptionToken}`)
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('GET /api/v1/admin/reservations - should forbid Waiter from retrieving reservations', async () => {
    const res = await request(app)
      .get('/api/v1/admin/reservations')
      .set('Authorization', `Bearer ${waiterToken}`)
      .expect(403);

    expect(res.body.success).toBe(false);
  });
});
