import getPrismaClient, { pool } from '../config/database';
import logger from '../config/logger';

const prisma = getPrismaClient();

async function main() {
  const result = await pool.query(`
    SELECT
      o.id,
      o.order_number,
      o.status,
      o.accepted_by_id,
      sa.full_name as accepted_by_name,
      o.prepared_by_id,
      sp.full_name as prepared_by_name,
      o.served_by_id,
      ss.full_name as served_by_name
    FROM orders o
    LEFT JOIN staff sa ON o.accepted_by_id = sa.id
    LEFT JOIN staff sp ON o.prepared_by_id = sp.id
    LEFT JOIN staff ss ON o.served_by_id = ss.id
    ORDER BY o.created_at DESC
    LIMIT 5
  `);

  console.log("=== Active Orders (Recent 5) ===");
  console.log(JSON.stringify(result.rows, null, 2));

  const historyResult = await pool.query(`
    SELECT
      h.id,
      h.order_number,
      h.status,
      h.accepted_by_id,
      sa.full_name as accepted_by_name,
      h.prepared_by_id,
      sp.full_name as prepared_by_name,
      h.served_by_id,
      ss.full_name as served_by_name
    FROM order_history h
    LEFT JOIN staff sa ON h.accepted_by_id = sa.id
    LEFT JOIN staff sp ON h.prepared_by_id = sp.id
    LEFT JOIN staff ss ON h.served_by_id = ss.id
    ORDER BY h.created_at DESC
    LIMIT 5
  `);

  console.log("\n=== Order History (Recent 5) ===");
  console.log(JSON.stringify(historyResult.rows, null, 2));
}

main()
  .catch((e) => {
    logger.error('Failed to query orders:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
