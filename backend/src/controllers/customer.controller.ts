import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import getPrismaClient from '../config/database';
import logger from '../config/logger';

const prisma: PrismaClient = getPrismaClient();

/**
 * Get all customers with pagination and filtering
 */
export const getCustomers = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      segment,
      tier,
      lifecycle,
      city
    } = req.query;

    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);

    // Build where clause
    const where: any = {
      is_deleted: false,
    };

    if (search) {
      where.OR = [
        { full_name: { contains: String(search), mode: 'insensitive' } },
        { email: { contains: String(search), mode: 'insensitive' } },
        { mobile: { contains: String(search) } },
        { customer_number: { contains: String(search) } },
      ];
    }

    if (segment) where.customer_segment = String(segment);
    if (tier) where.customer_tier = String(tier);
    if (lifecycle) where.lifecycle_stage = String(lifecycle);
    if (city) where.city = String(city);

    // Get total count
    const total = await prisma.customers.count({ where });

    // Get customers
    const customers = await prisma.customers.findMany({
      where,
      skip,
      take,
      orderBy: { created_at: 'desc' },
      select: {
        id: true,
        customer_number: true,
        full_name: true,
        email: true,
        mobile: true,
        city: true,
        customer_segment: true,
        customer_tier: true,
        lifecycle_stage: true,
        status: true,
        visit_count: true,
        total_spend_amount: true,
        average_bill_amount: true,
        last_visit_date: true,
        created_at: true,
      },
    });

    res.json({
      success: true,
      data: {
        customers,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          totalPages: Math.ceil(total / Number(limit)),
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching customers:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to fetch customers',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
};

/**
 * Get customer by ID
 */
export const getCustomerById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };

    const customer = await prisma.customers.findUnique({
      where: { id },
      include: {
        orders: {
          take: 10,
          orderBy: { ordered_at: 'desc' },
          select: {
            id: true,
            order_number: true,
            order_type: true,
            channel: true,
            status: true,
            total_amount: true,
            ordered_at: true,
          },
        },
        reservations: {
          take: 10,
          orderBy: { created_at: 'desc' },
          select: {
            id: true,
            reservation_number: true,
            party_size: true,
            status: true,
            booked_for: true,
            created_at: true,
          },
        },
        reviews: {
          take: 5,
          orderBy: { submitted_at: 'desc' },
          select: {
            id: true,
            overall_stars: true,
            comment: true,
            submitted_at: true,
          },
        },
      },
    });

    if (!customer || customer.is_deleted) {
      res.status(404).json({
        success: false,
        error: { message: 'Customer not found' },
      });
      return;
    }

    res.json({
      success: true,
      data: customer,
    });
  } catch (error) {
    logger.error('Error fetching customer:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to fetch customer',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
};

/**
 * Create new customer
 */
export const createCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      full_name,
      email,
      mobile,
      date_of_birth,
      city,
      state,
      postal_code,
      customer_segment,
      lead_source,
      preferred_cuisine,
    } = req.body;

    // Check for duplicate email or mobile
    if (email || mobile) {
      const existing = await prisma.customers.findFirst({
        where: {
          OR: [
            email ? { email } : {},
            mobile ? { mobile } : {},
          ],
          is_deleted: false,
        },
      });

      if (existing) {
        res.status(409).json({
          success: false,
          error: { message: 'Customer with this email or mobile already exists' },
        });
        return;
      }
    }

    const customer = await prisma.customers.create({
      data: {
        restaurant_id: process.env.DEFAULT_RESTAURANT_ID!,
        customer_number: '', // Will be auto-generated by trigger
        full_name,
        email: email || null,
        mobile: mobile || null,
        date_of_birth: date_of_birth ? new Date(date_of_birth) : null,
        city: city || null,
        state: state || null,
        postal_code: postal_code || null,
        customer_segment: customer_segment || null,
        lead_source: lead_source || null,
        preferred_cuisine: preferred_cuisine || null,
        status: 'Active',
        customer_tier: 'Standard',
      },
    });

    logger.info(`Customer created: ${customer.id}`);

    res.status(201).json({
      success: true,
      data: customer,
      message: 'Customer created successfully',
    });
  } catch (error) {
    logger.error('Error creating customer:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to create customer',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
};

/**
 * Update customer
 */
export const updateCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };
    const updateData = req.body;

    // Remove fields that shouldn't be updated directly
    delete updateData.id;
    delete updateData.customer_number;
    delete updateData.restaurant_id;
    delete updateData.created_at;

    const customer = await prisma.customers.update({
      where: { id },
      data: updateData,
    });

    logger.info(`Customer updated: ${id}`);

    res.json({
      success: true,
      data: customer,
      message: 'Customer updated successfully',
    });
  } catch (error) {
    logger.error('Error updating customer:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to update customer',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
};

/**
 * Delete customer (soft delete)
 */
export const deleteCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as { id: string };

    await prisma.customers.update({
      where: { id },
      data: { is_deleted: true },
    });

    logger.info(`Customer deleted: ${id}`);

    res.json({
      success: true,
      message: 'Customer deleted successfully',
    });
  } catch (error) {
    logger.error('Error deleting customer:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to delete customer',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
};

/**
 * Get customer statistics
 */
export const getCustomerStats = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [
      totalCustomers,
      activeCustomers,
      tierStats,
      lifecycleStats,
      revenueStats,
    ] = await Promise.all([
      prisma.customers.count({ where: { is_deleted: false } }),
      prisma.customers.count({ where: { status: 'Active', is_deleted: false } }),
      prisma.customers.groupBy({
        by: ['customer_tier'],
        where: { is_deleted: false },
        _count: true,
        _sum: { total_spend_amount: true },
      }),
      prisma.customers.groupBy({
        by: ['lifecycle_stage'],
        where: { is_deleted: false },
        _count: true,
      }),
      prisma.customers.aggregate({
        where: { is_deleted: false },
        _sum: { total_spend_amount: true },
        _avg: { average_bill_amount: true },
      }),
    ]);

    res.json({
      success: true,
      data: {
        totalCustomers,
        activeCustomers,
        tierDistribution: tierStats,
        lifecycleDistribution: lifecycleStats,
        revenue: {
          total: revenueStats._sum.total_spend_amount || 0,
          averageBill: revenueStats._avg.average_bill_amount || 0,
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching customer stats:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to fetch customer statistics',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
};

/**
 * Search customers by legacy ID
 */
export const searchByLegacyId = async (req: Request, res: Response): Promise<void> => {
  try {
    const { legacyId } = req.params as { legacyId: string };

    const customer = await prisma.customers.findFirst({
      where: {
        legacy_customer_id: legacyId,
        is_deleted: false,
      },
    });

    if (!customer) {
      res.status(404).json({
        success: false,
        error: { message: 'Customer not found with this legacy ID' },
      });
      return;
    }

    res.json({
      success: true,
      data: customer,
    });
  } catch (error) {
    logger.error('Error searching customer by legacy ID:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Failed to search customer',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
    });
  }
};

 
