import getPrismaClient from '../config/database';
import { hashPassword } from '../utils/password.utils';
import logger from '../config/logger';

const prisma = getPrismaClient();

async function main() {
  const email = 'demo@bitebuddy.com';
  const password = 'demo1234';
  
  const existing = await prisma.staff.findUnique({
    where: { email }
  });
  
  if (existing) {
    logger.info('Demo staff user already exists.');
    return;
  }
  
  const hashedPassword = await hashPassword(password);
  
  const staff = await prisma.staff.create({
    data: {
      restaurant_id: '00000000-0000-0000-0000-000000000001',
      employee_id: 'EMP-DEMO',
      full_name: 'Demo Admin',
      email,
      phone: '+91-9876543219',
      password_hash: hashedPassword,
      role: 'Admin',
      is_active: true,
    }
  });
  
  logger.info(`✓ Seeded demo staff user successfully: ${staff.email}`);
}

main()
  .catch((e) => {
    logger.error('Failed to seed demo user:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
