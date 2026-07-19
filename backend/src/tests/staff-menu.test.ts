import request from 'supertest';
import app from '../server';
import { connectDatabase, disconnectDatabase, pool } from '../config/database';

describe('Staff Inductions & Menu Editing Integration Tests', () => {
  let adminToken = '';
  let waiterToken = '';
  let waiterId = '';
  let targetItemId = '';
  const testEmail = `waiter_test_${Date.now()}@bitebuddy.com`;

  beforeAll(async () => {
    // Set node environment to test explicitly
    process.env.NODE_ENV = 'test';
    // Establish database connection
    await connectDatabase();

    // Clean up any test records to ensure clean state
    await pool.query("DELETE FROM staff WHERE email = 'admin-test@bitebuddy.com' OR email LIKE 'waiter_test_%'");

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

    // Get an existing menu item ID to test updating
    const menuRes = await pool.query('SELECT id FROM menu_items LIMIT 1');
    targetItemId = menuRes.rows[0]?.id;
  });

  afterAll(async () => {
    // Cleanup temporary test staff members
    await pool.query("DELETE FROM staff WHERE email LIKE 'waiter_test_%'");
    // Clean up connections gracefully
    await disconnectDatabase();
    await pool.end();
  });

  // 1. Verify Staff Registration Restriction (No anonymous self-registration)
  test('POST /api/v1/auth/staff/register - should fail to register staff member without admin token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/staff/register')
      .send({
        email: testEmail,
        password: 'Password@123',
        full_name: 'Unauthorised Waiter',
        role: 'Waiter',
      });

    // Should return 401 Unauthorized because no Authorization header is provided
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  // 2. Admin registering staff member
  test('POST /api/v1/auth/staff/register - should allow Admin to register staff member', async () => {
    const res = await request(app)
      .post('/api/v1/auth/staff/register')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: testEmail,
        password: 'Password@123',
        full_name: 'Test Waiter',
        role: 'Waiter',
      })
      .expect(201);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body.data.user).toHaveProperty('email', testEmail);
    waiterId = res.body.data.user.id;
  });

  // 3. Verify staff cannot register another staff member
  test('POST /api/v1/auth/staff/register - should not allow non-admin staff member to register other staff', async () => {
    // 3a. Login as the newly created waiter to get their token
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: testEmail,
        password: 'Password@123',
      })
      .expect(200);

    waiterToken = loginRes.body?.data?.accessToken || '';

    // 3b. Try to register another staff member using waiter token
    const res = await request(app)
      .post('/api/v1/auth/staff/register')
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({
        email: `another_${Date.now()}@bitebuddy.com`,
        password: 'Password@123',
        full_name: 'Should Fail',
        role: 'Waiter',
      });

    // Should return 403 Forbidden because waiter is not Admin/Manager/superAdmin
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  // 4. Admin resets staff password
  test('POST /api/v1/auth/staff/reset-password - should allow Admin to reset staff password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/staff/reset-password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        staffId: waiterId,
        newPassword: 'NewPassword@123',
      })
      .expect(200);

    expect(res.body).toHaveProperty('success', true);
    expect(res.body.message).toBe('Password reset successfully');

    // Verify waiter can now log in with the new password
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: testEmail,
        password: 'NewPassword@123',
      })
      .expect(200);

    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.data).toHaveProperty('accessToken');
  });

  // 5. Non-admin cannot reset staff password
  test('POST /api/v1/auth/staff/reset-password - should forbid non-admin staff from resetting password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/staff/reset-password')
      .set('Authorization', `Bearer ${waiterToken}`)
      .send({
        staffId: waiterId,
        newPassword: 'HackPassword@123',
      })
      .expect(403);

    expect(res.body.success).toBe(false);
  });

  // 6. Admin can edit/update menu items
  test('PUT /api/v1/menu/items/:id - should update menu item description and price', async () => {
    if (!targetItemId) {
      console.warn('Skipping menu update test because no existing menu items were found.');
      return;
    }

    // Fetch current item details
    const fetchRes = await request(app)
      .get(`/api/v1/menu/items`)
      .expect(200);
      
    const currentItem = fetchRes.body.data.find((item: any) => item.id === targetItemId);
    const originalPrice = Number(currentItem.price);
    const originalDesc = currentItem.description || '';

    // Update item
    const newPrice = originalPrice + 10;
    const newDesc = originalDesc + ' (Updated)';
    
    const updateRes = await request(app)
      .put(`/api/v1/menu/items/${targetItemId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: currentItem.name,
        price: newPrice,
        category_id: currentItem.category_id,
        is_veg: currentItem.is_veg,
        is_available: currentItem.is_available,
        description: newDesc,
        item_code: currentItem.item_code
      })
      .expect(200);

    expect(updateRes.body.success).toBe(true);

    // Verify change is persisted
    const verifyRes = await request(app)
      .get(`/api/v1/menu/items`)
      .expect(200);

    const updatedItem = verifyRes.body.data.find((item: any) => item.id === targetItemId);
    expect(Number(updatedItem.price)).toBe(newPrice);
    expect(updatedItem.description).toBe(newDesc);

    // Revert changes
    await request(app)
      .put(`/api/v1/menu/items/${targetItemId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: currentItem.name,
        price: originalPrice,
        category_id: currentItem.category_id,
        is_veg: currentItem.is_veg,
        is_available: currentItem.is_available,
        description: originalDesc,
        item_code: currentItem.item_code
      })
      .expect(200);
  });
});
