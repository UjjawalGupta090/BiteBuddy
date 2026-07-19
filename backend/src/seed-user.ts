import getPrismaClient from './config/database';
import { hashPassword } from './utils/password.utils';

const prisma = getPrismaClient();

async function run() {
  try {
    const email = 'u@gmail.com';
    const password = '1234';
    const hashedPassword = await hashPassword(password);
    const restaurantId = process.env.DEFAULT_RESTAURANT_ID || '00000000-0000-0000-0000-000000000001';

    console.log(`Hashing password for ${email}...`);

    const existing = await prisma.customers.findFirst({
      where: { email },
    });

    if (existing) {
      console.log(`User ${email} already exists. Updating password...`);
      await prisma.customers.update({
        where: { id: existing.id },
        data: {
          password_hash: hashedPassword,
          status: 'Active',
          is_deleted: false,
        },
      });
      console.log(`User ${email} updated successfully.`);
    } else {
      console.log(`User ${email} not found. Creating a new customer...`);
      const customerNumber = `CUST-${Date.now()}-SEED`;
      await prisma.customers.create({
        data: {
          restaurant_id: restaurantId,
          customer_number: customerNumber,
          full_name: 'Seeded User',
          email: email,
          mobile: '9876543210',
          password_hash: hashedPassword,
          status: 'Active',
          customer_tier: 'Standard',
          visit_count: 0,
          total_spend_amount: 0,
          average_bill_amount: 0,
          is_deleted: false,
        },
      });
      console.log(`User ${email} created successfully.`);
    }
    process.exit(0);
  } catch (error) {
    console.error('Failed to seed user:', error);
    process.exit(1);
  }
}

run();
