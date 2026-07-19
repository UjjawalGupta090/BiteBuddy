import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import logger from './logger';
import dotenv from 'dotenv';

dotenv.config();

// Create PostgreSQL connection pool
const dbUrl = process.env.DATABASE_URL || 'postgresql://postgres:1234@localhost:5432/bitebuddy_crm';
export const pool = new Pool({
  connectionString: dbUrl,
  options: '-c timezone=UTC',
  ssl: dbUrl.includes('amazonaws.com') ? { rejectUnauthorized: false } : undefined,
});

const adapter = new PrismaPg(pool);

// Singleton Prisma Client instance
let prisma: PrismaClient;

export const getPrismaClient = (): PrismaClient => {
  if (!prisma) {
    prisma = new PrismaClient({
      adapter,
      log: [
        { level: 'query', emit: 'event' },
        { level: 'error', emit: 'stdout' },
        { level: 'warn', emit: 'stdout' },
      ],
    });

    // Log queries in development
    if (process.env.NODE_ENV === 'development') {
      prisma.$on('query' as never, (e: any) => {
        logger.debug(`Query: ${e.query}`);
        logger.debug(`Duration: ${e.duration}ms`);
      });
    }

    // Handle shutdown gracefully
    process.on('beforeExit', async () => {
      await prisma.$disconnect();
      logger.info('Prisma Client disconnected');
    });
  }

  return prisma;
};

export const connectDatabase = async (): Promise<void> => {
  try {
    const client = getPrismaClient();
    await client.$connect();
    logger.info('✓ Database connected successfully');
    
    // Auto-setup archive tables on launch
    await pool.query(`
      CREATE TABLE IF NOT EXISTS order_history (
          id UUID PRIMARY KEY,
          restaurant_id UUID NOT NULL,
          reservation_id UUID,
          table_id UUID,
          customer_id UUID,
          order_number VARCHAR(50) NOT NULL,
          external_order_id VARCHAR(255),
          order_type VARCHAR(50) NOT NULL,
          channel VARCHAR(50) NOT NULL,
          actor_id UUID,
          guest_name VARCHAR(255),
          guest_phone VARCHAR(20),
          status VARCHAR(50),
          payment_status VARCHAR(50),
          ordered_at TIMESTAMP WITH TIME ZONE,
          preparing_at TIMESTAMP WITH TIME ZONE,
          ready_at TIMESTAMP WITH TIME ZONE,
          served_at TIMESTAMP WITH TIME ZONE,
          subtotal_amount DECIMAL(12,2) NOT NULL,
          tax_amount DECIMAL(12,2),
          total_amount DECIMAL(12,2) NOT NULL,
          discount_percent DECIMAL(5,2) DEFAULT 0.00,
          payment_method VARCHAR(50),
          chef_note TEXT,
          session_id UUID,
          member_id VARCHAR(50),
          is_session_order BOOLEAN,
          created_at TIMESTAMP WITH TIME ZONE,
          updated_at TIMESTAMP WITH TIME ZONE,
          archived_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS order_item_history (
          id UUID PRIMARY KEY,
          order_id UUID NOT NULL REFERENCES order_history(id) ON DELETE CASCADE,
          menu_item_id UUID,
          item_name VARCHAR(255) NOT NULL,
          quantity INTEGER NOT NULL,
          unit_price DECIMAL(10,2) NOT NULL,
          line_total DECIMAL(12,2) NOT NULL,
          customisations_json JSONB,
          chef_note TEXT,
          item_status VARCHAR(50),
          created_at TIMESTAMP WITH TIME ZONE
      );
    `);
    
    logger.info('✓ Order history database schemas initialized');

    // Auto-setup waiter assignment and attendance tables on launch
    await pool.query(`
      ALTER TABLE table_sessions 
      ADD COLUMN IF NOT EXISTS assigned_waiter_id UUID REFERENCES staff(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS waiter_assigned_at TIMESTAMP WITH TIME ZONE;
    `);

    await pool.query(`
      ALTER TABLE orders 
      ADD COLUMN IF NOT EXISTS accepted_by_id UUID REFERENCES staff(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS prepared_by_id UUID REFERENCES staff(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS served_by_id UUID REFERENCES staff(id) ON DELETE SET NULL;
    `);

    await pool.query(`
      ALTER TABLE order_history 
      ADD COLUMN IF NOT EXISTS accepted_by_id UUID REFERENCES staff(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS prepared_by_id UUID REFERENCES staff(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS served_by_id UUID REFERENCES staff(id) ON DELETE SET NULL;
    `);
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS staff_attendance (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
          clock_in TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
          clock_out TIMESTAMP WITH TIME ZONE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE staff_attendance ADD COLUMN IF NOT EXISTS attendance_status VARCHAR(50) DEFAULT 'Active';
    `);

    // Auto-setup waiter_pickup_tasks table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS waiter_pickup_tasks (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
          order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          waiter_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
          table_number VARCHAR(50) NOT NULL,
          status VARCHAR(50) NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_waiter_pickup_tasks_waiter_status ON waiter_pickup_tasks(waiter_id, status);
    `);

    logger.info('✓ Staff attendance, waiter tasks, and table session waiter schemas auto-initialized');


    // Sync table capacities with frontend UI to eliminate data mismatches
    await pool.query(`
      UPDATE tables SET capacity = CASE table_number
        WHEN 1 THEN 2
        WHEN 2 THEN 2
        WHEN 3 THEN 6
        WHEN 4 THEN 4
        WHEN 5 THEN 4
        WHEN 6 THEN 4
        WHEN 7 THEN 2
        WHEN 8 THEN 4
        WHEN 9 THEN 2
        WHEN 10 THEN 8
        WHEN 11 THEN 4
        WHEN 13 THEN 10
        ELSE capacity
      END
      WHERE table_number IN (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13);
    `);
    logger.info('✓ Restaurant table capacities synchronized with PWA floorplan layout');

    // Seed demo staff members
    try {
      const bcrypt = await import('bcrypt');
      const BCRYPT_ROUNDS = 10;
      const staffMembers = [
        { email: 'superadmin@bitebuddy.com', role: 'superAdmin', name: 'Super Admin User', password: 'SuperAdmin@123' },
        { email: 'admin@bitebuddy.com', role: 'Admin', name: 'Admin User', password: 'Admin@123' },
        { email: 'manager@bitebuddy.com', role: 'Admin', name: 'Manager User', password: 'Manager@123' },
        { email: 'waiter@bitebuddy.com', role: 'Waiter', name: 'Waiter User', password: 'Waiter@123' },
        { email: 'chef@bitebuddy.com', role: 'Chef', name: 'Chef User', password: 'Chef@123' },
        { email: 'delivery@bitebuddy.com', role: 'Delivery Person', name: 'Delivery User', password: 'Delivery@123' },
        { email: 'reception@bitebuddy.com', role: 'Reception', name: 'Reception User', password: 'Reception@123' },
      ];

      for (const s of staffMembers) {
        const check = await pool.query('SELECT id FROM staff WHERE email = $1', [s.email]);
        const hash = await bcrypt.hash(s.password, BCRYPT_ROUNDS);
        if (check.rows.length === 0) {
          const empId = `EMP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
          await pool.query(
            `INSERT INTO staff (id, restaurant_id, full_name, email, password_hash, role, is_active, employee_id)
             VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, true, $6)`,
            ['00000000-0000-0000-0000-000000000001', s.name, s.email, hash, s.role, empId]
          );
          logger.info(`✓ Seeded demo staff member: ${s.email} (${s.role})`);
        } else {
          await pool.query(
            `UPDATE staff SET password_hash = $1, role = $2, is_active = true WHERE email = $3`,
            [hash, s.role, s.email]
          );
          logger.info(`✓ Updated/reset demo staff member password: ${s.email} (${s.role})`);
        }
      }
    } catch (err) {
      logger.error('Failed to seed demo staff:', err);
    }
  } catch (error) {
    logger.error('✗ Database connection failed:', error);
    process.exit(1);
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  try {
    await prisma?.$disconnect();
    logger.info('Database disconnected');
  } catch (error) {
    logger.error('Error disconnecting database:', error);
  }
};

export default getPrismaClient;

 
