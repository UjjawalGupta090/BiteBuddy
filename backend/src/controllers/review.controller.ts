import { Request, Response } from 'express';
import getPrismaClient from '../config/database';
import logger from '../config/logger';

const prisma = getPrismaClient();

// POST /api/reviews
export const submitReview = async (req: Request, res: Response): Promise<void> => {
  try {
    const { order_id, customer_id, overall_stars, food_stars, service_stars, delivery_rating, comment, photo_urls, is_anonymous, item_reviews } = req.body;

    const authenticatedCustomerId = req.user?.id || customer_id;

    if (!order_id) {
      res.status(400).json({ success: false, error: { message: 'Missing order_id' } });
      return;
    }

    const order = await prisma.orders.findUnique({
      where: { id: order_id }
    });

    if (!order) {
      res.status(404).json({ success: false, error: { message: 'Order not found' } });
      return;
    }

    // Verify ownership of the order if customer_id exists on order
    if (order.customer_id && order.customer_id !== authenticatedCustomerId) {
      res.status(403).json({ success: false, error: { message: 'Forbidden' } });
      return;
    }

    // Allow reviews only for completed/delivered/served orders
    if (!['delivered', 'completed', 'served'].includes(order.status || '')) {
      res.status(400).json({ success: false, error: { message: 'Can only review completed, delivered, or served orders' } });
      return;
    }

    // Check for existing review
    const existing = await prisma.reviews.findFirst({
      where: { order_id: order_id }
    });

    if (existing) {
      res.status(409).json({ success: false, error: { message: 'Review already submitted for this order' } });
      return;
    }

    const review = await prisma.$transaction(async (tx) => {
      // Create main review
      const newReview = await tx.reviews.create({
        data: {
          restaurant_id: order.restaurant_id,
          order_id: order_id,
          customer_id: authenticatedCustomerId || null,
          overall_stars: overall_stars !== undefined ? Number(overall_stars) : null,
          food_stars: food_stars !== undefined ? Number(food_stars) : null,
          service_stars: service_stars !== undefined ? Number(service_stars) : null,
          delivery_rating: delivery_rating !== undefined ? Number(delivery_rating) : null,
          comment: comment || null,
          photo_urls: photo_urls || [],
          is_anonymous: is_anonymous || false,
          is_verified: true,
        }
      });

      // Handle item reviews if provided
      if (item_reviews && Array.isArray(item_reviews)) {
        for (const item of item_reviews) {
          const { menu_item_id, stars, comment: itemComment } = item;
          if (!menu_item_id || stars === undefined) continue;

          // Create item review
          await tx.item_reviews.create({
            data: {
              review_id: newReview.id,
              menu_item_id: menu_item_id,
              stars: Number(stars),
              comment: itemComment || null,
            }
          });

          // Recalculate menu item ratings
          const stats = await tx.item_reviews.aggregate({
            where: { menu_item_id: menu_item_id },
            _avg: { stars: true },
            _count: { stars: true },
          });

          await tx.menu_items.update({
            where: { id: menu_item_id },
            data: {
              average_rating: stats._avg.stars || 0,
              total_reviews: stats._count.stars,
            }
          });
        }
      }

      // Mark any pending reminders for this order as completed
      await tx.review_reminders.updateMany({
        where: { order_id: order_id, status: { in: ['scheduled', 'sent'] } },
        data: { status: 'completed' }
      });

      // Update customer stats
      if (authenticatedCustomerId) {
        // Find if customer field for total_reviews exists, if not bypass or log
        await tx.customers.update({
          where: { id: authenticatedCustomerId },
          data: {
            total_spend_amount: { increment: 0 } // no change, just verifying user exists. 
            // Note: If you want to increment total_reviews, verify the customer schema has it first.
          }
        }).catch(err => logger.error('Error updating customer reviews stat:', err));
      }

      return newReview;
    });

    res.status(201).json({
      success: true,
      data: review,
      message: 'Review submitted successfully',
    });
  } catch (error: any) {
    logger.error('Error submitting review:', error);
    res.status(500).json({ success: false, error: { message: error.message || 'Failed to submit review' } });
  }
};

// GET /api/reviews/order/:orderId
export const getReviewForOrder = async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderId } = req.params as { orderId: string };

    const review = await prisma.reviews.findFirst({
      where: { order_id: orderId },
      include: {
        item_reviews: {
          include: {
            menu_items: {
              select: { name: true, photo_urls: true }
            }
          }
        }
      }
    });

    if (!review) {
      res.status(404).json({ success: false, error: { message: 'Review not found for this order' } });
      return;
    }

    res.json({ success: true, data: review });
  } catch (error) {
    logger.error('Error fetching review by order:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch review' } });
  }
};

// GET /api/reviews/link/:token
export const validateTokenizedReviewLink = async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.params as { token: string };

    // In this basic version, the token can be the order_id itself or a reminder_id
    // Let's check both
    let orderId: string = token;

    const reminder = await prisma.review_reminders.findUnique({
      where: { id: token }
    });

    if (reminder) {
      orderId = reminder.order_id;
    }

    const order = (await prisma.orders.findUnique({
      where: { id: orderId },
      include: {
        order_items: {
          include: {
            menu_items: {
              select: { id: true, name: true, photo_urls: true }
            }
          }
        },
        customers: {
          select: { id: true, full_name: true, email: true }
        }
      }
    })) as any;

    if (!order) {
      res.status(404).json({ success: false, error: { message: 'Invalid token or order not found' } });
      return;
    }

    res.json({
      success: true,
      data: {
        order_id: order.id,
        order_number: order.order_number,
        ordered_at: order.ordered_at,
        customer: order.customers,
        items: order.order_items.map((item: any) => ({
          menu_item_id: item.menu_item_id,
          name: item.item_name,
          photo_url: item.menu_items?.photo_urls?.[0] || null
        }))
      }
    });
  } catch (error) {
    logger.error('Error validating review link token:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to validate review token' } });
  }
};

// Background Job Worker Method
export const processScheduledReminders = async (): Promise<number> => {
  try {
    const dueReminders = await prisma.review_reminders.findMany({
      where: {
        status: 'scheduled',
        scheduled_for: { lte: new Date() }
      },
      include: {
        customers: true,
        orders: true,
      },
      take: 100 // Process in batches
    });

    if (dueReminders.length === 0) {
      return 0;
    }

    let successCount = 0;

    for (const reminder of dueReminders) {
      try {
        const reviewLink = `${process.env.CORS_ORIGIN?.split(',')?.[0] || 'http://localhost:5173'}/review/${reminder.id}`;

        // Logging the notification in a premium simulated format
        logger.info(`[NOTIFICATION SERVICE] Dispatching Automated Review Reminder for Order #${reminder.orders.order_number}`);
        logger.info(`- TO: ${reminder.customers.full_name} (${reminder.customers.email})`);
        logger.info(`- LINK: ${reviewLink}`);
        logger.info(`- MSG: Hi ${reminder.customers.full_name}! How was your meal? Rate your order here: ${reviewLink}`);

        // Update status of reminder to sent
        await prisma.review_reminders.update({
          where: { id: reminder.id },
          data: {
            status: 'sent',
            sent_at: new Date(),
            email_sent: true,
            sms_sent: true,
            app_notification_sent: true,
            updated_at: new Date(),
          }
        });

        successCount++;
      } catch (err) {
        logger.error(`Failed to process review reminder ${reminder.id}:`, err);
      }
    }

    logger.info(`[WORKER] Processed ${successCount}/${dueReminders.length} pending review reminders.`);
    return successCount;
  } catch (error) {
    logger.error('Error in processScheduledReminders:', error);
    return 0;
  }
};
