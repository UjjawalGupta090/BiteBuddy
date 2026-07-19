import { Request, Response } from 'express';
import { hashPassword, comparePassword, validatePasswordStrength } from '../utils/password.utils';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt.utils';
import logger from '../config/logger';
import getPrismaClient from '../config/database';

const prisma = getPrismaClient();

export const registerCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, full_name, mobile } = req.body;

    // Validate password strength
    const passwordValidation = validatePasswordStrength(password);
    if (!passwordValidation.isValid) {
      res.status(400).json({
        success: false,
        error: {
          message: 'Password does not meet requirements',
          details: passwordValidation.errors,
        },
      });
      return;
    }

    // Check if customer already exists (with dynamic fields to avoid null/empty matches)
    const orConditions: any[] = [];
    if (email && typeof email === 'string' && email.trim() !== '') {
      orConditions.push({ email: email.trim().toLowerCase() });
    }
    if (mobile && typeof mobile === 'string' && mobile.trim() !== '') {
      orConditions.push({ mobile: mobile.trim() });
    }

    let existingCustomer = null;
    if (orConditions.length > 0) {
      existingCustomer = await prisma.customers.findFirst({
        where: {
          OR: orConditions,
        },
      });
    }

    if (existingCustomer) {
      if (!existingCustomer.password_hash) {
        // Legacy customer claiming account
        const hashedPassword = await hashPassword(password);
        
        const updatedCustomer = await prisma.customers.update({
          where: { id: existingCustomer.id },
          data: {
            password_hash: hashedPassword,
            full_name: full_name || existingCustomer.full_name,
            email: email ? email.trim().toLowerCase() : existingCustomer.email,
            mobile: mobile ? mobile.trim() : existingCustomer.mobile,
            status: 'Active',
            updated_at: new Date(),
          },
        });
        
        // Generate tokens
        const accessToken = generateAccessToken({
          id: updatedCustomer.id,
          email: updatedCustomer.email!,
          role: 'customer',
          restaurantId: updatedCustomer.restaurant_id,
        });

        const refreshToken = generateRefreshToken({
          id: updatedCustomer.id,
          email: updatedCustomer.email!,
          role: 'customer',
          restaurantId: updatedCustomer.restaurant_id,
        });

        logger.info(`Legacy customer claimed account: ${updatedCustomer.email}`);

        res.status(200).json({
          success: true,
          data: {
            user: {
              id: updatedCustomer.id,
              email: updatedCustomer.email,
              full_name: updatedCustomer.full_name,
              mobile: updatedCustomer.mobile,
              role: 'customer',
              customer_number: updatedCustomer.customer_number,
            },
            accessToken,
            refreshToken,
          },
          message: 'Legacy account successfully claimed and registered',
        });
        return;
      } else {
        res.status(409).json({
          success: false,
          error: { message: 'Email or mobile already registered' },
        });
        return;
      }
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Generate customer number
    const customerNumber = `CUST-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // Create customer
    const customer = await prisma.customers.create({
      data: {
        restaurant_id: process.env.DEFAULT_RESTAURANT_ID!,
        customer_number: customerNumber,
        full_name,
        email,
        mobile: mobile || null,
        password_hash: hashedPassword,
        status: 'Active',
        customer_tier: 'Standard',
        visit_count: 0,
        total_spend_amount: 0,
        average_bill_amount: 0,
        marketing_opt_in: true,
        sms_opt_in: true,
        email_opt_in: true,
        is_deleted: false,
      },
    });

    // Generate tokens
    const accessToken = generateAccessToken({
      id: customer.id,
      email: customer.email!,
      role: 'customer',
      restaurantId: customer.restaurant_id,
    });

    const refreshToken = generateRefreshToken({
      id: customer.id,
      email: customer.email!,
      role: 'customer',
      restaurantId: customer.restaurant_id,
    });

    logger.info(`New customer registered: ${customer.email}`);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: customer.id,
          email: customer.email,
          full_name: customer.full_name,
          mobile: customer.mobile,
          role: 'customer',
          customer_number: customer.customer_number,
        },
        accessToken,
        refreshToken,
      },
      message: 'Registration successful',
    });
  } catch (error) {
    logger.error('Customer registration error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Registration failed' },
    });
  }
};

export const loginCustomer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    // Find customer
    const customer = await prisma.customers.findFirst({
      where: {
        email,
        is_deleted: false,
        status: 'Active',
      },
    });

    if (!customer || !customer.password_hash) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid credentials' },
      });
      return;
    }

    // Verify password
    const isPasswordValid = await comparePassword(password, customer.password_hash);

    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid credentials' },
      });
      return;
    }

    // Generate tokens
    const accessToken = generateAccessToken({
      id: customer.id,
      email: customer.email!,
      role: 'customer',
      restaurantId: customer.restaurant_id,
    });

    const refreshToken = generateRefreshToken({
      id: customer.id,
      email: customer.email!,
      role: 'customer',
      restaurantId: customer.restaurant_id,
    });

    // Update last visit date
    await prisma.customers.update({
      where: { id: customer.id },
      data: { 
        last_visit_date: new Date(),
        updated_at: new Date(),
      },
    });

    logger.info(`Customer logged in: ${customer.email}`);

    res.json({
      success: true,
      data: {
        user: {
          id: customer.id,
          email: customer.email,
          full_name: customer.full_name,
          mobile: customer.mobile,
          role: 'customer',
          customer_number: customer.customer_number,
        },
        accessToken,
        refreshToken,
      },
      message: 'Login successful',
    });
  } catch (error) {
    logger.error('Customer login error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Login failed' },
    });
  }
};

export const getCustomerProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
      });
      return;
    }

    const customer = await prisma.customers.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        customer_number: true,
        full_name: true,
        email: true,
        mobile: true,
        date_of_birth: true,
        city: true,
        state: true,
        postal_code: true,
        customer_tier: true,
        preferred_cuisine: true,
        visit_count: true,
        total_spend_amount: true,
        average_bill_amount: true,
        status: true,
        created_at: true,
      },
    });

    if (!customer) {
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
    logger.error('Get customer profile error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to fetch profile' },
    });
  }
};

export const updateCustomerProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
      });
      return;
    }

    const { full_name, mobile, date_of_birth, city, state, postal_code, preferred_cuisine } = req.body;

    const customer = await prisma.customers.update({
      where: { id: req.user.id },
      data: {
        full_name: full_name || undefined,
        mobile: mobile || undefined,
        date_of_birth: date_of_birth ? new Date(date_of_birth) : undefined,
        city: city || undefined,
        state: state || undefined,
        postal_code: postal_code || undefined,
        preferred_cuisine: preferred_cuisine || undefined,
        updated_at: new Date(),
      },
      select: {
        id: true,
        customer_number: true,
        full_name: true,
        email: true,
        mobile: true,
        date_of_birth: true,
        city: true,
        state: true,
        postal_code: true,
        preferred_cuisine: true,
      },
    });

    logger.info(`Customer profile updated: ${customer.email}`);

    res.json({
      success: true,
      data: customer,
      message: 'Profile updated successfully',
    });
  } catch (error) {
    logger.error('Update customer profile error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to update profile' },
    });
  }
};

export const changeCustomerPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
      });
      return;
    }

    const { currentPassword, newPassword } = req.body;

    // Get customer with password
    const customer = await prisma.customers.findUnique({
      where: { id: req.user.id },
    });

    if (!customer || !customer.password_hash) {
      res.status(404).json({
        success: false,
        error: { message: 'Customer not found' },
      });
      return;
    }

    // Verify current password
    const isPasswordValid = await comparePassword(currentPassword, customer.password_hash);

    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: { message: 'Current password is incorrect' },
      });
      return;
    }

    // Validate new password
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.isValid) {
      res.status(400).json({
        success: false,
        error: {
          message: 'New password does not meet requirements',
          details: passwordValidation.errors,
        },
      });
      return;
    }

    // Hash and update password
    const hashedPassword = await hashPassword(newPassword);
    await prisma.customers.update({
      where: { id: req.user.id },
      data: { 
        password_hash: hashedPassword,
        updated_at: new Date(),
      },
    });

    logger.info(`Password changed for customer: ${customer.email}`);

    res.json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    logger.error('Change customer password error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to change password' },
    });
  }
};

export const refreshCustomerToken = async (req: Request, res: Response): Promise<void> => {
  try {
    const { refreshToken: token } = req.body;

    if (!token) {
      res.status(400).json({
        success: false,
        error: { message: 'Refresh token required' },
      });
      return;
    }

    // Verify refresh token
    const { verifyToken } = await import('../utils/jwt.utils');
    const decoded = verifyToken(token);

    // Verify it's a customer token
    if (decoded.role !== 'customer') {
      res.status(403).json({
        success: false,
        error: { message: 'Invalid token type' },
      });
      return;
    }

    // Generate new access token
    const accessToken = generateAccessToken({
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      restaurantId: decoded.restaurantId,
    });

    res.json({
      success: true,
      data: { accessToken },
      message: 'Token refreshed',
    });
  } catch (error) {
    logger.error('Customer token refresh error:', error);
    res.status(401).json({
      success: false,
      error: { message: 'Invalid refresh token' },
    });
  }
};

export const addCustomerAddress = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }
    const { address_type, address_line1, address_line2, city, state, postal_code, latitude, longitude, is_default } = req.body;

    if (is_default) {
      await prisma.customer_addresses.updateMany({
        where: { customer_id: req.user.id, is_default: true },
        data: { is_default: false },
      });
    }

    const address = await prisma.customer_addresses.create({
      data: {
        customer_id: req.user.id,
        address_type,
        address_line1,
        address_line2: address_line2 || null,
        city,
        state: state || null,
        postal_code,
        latitude: latitude ? Number(latitude) : null,
        longitude: longitude ? Number(longitude) : null,
        is_default: is_default || false,
        is_active: true,
      },
    });

    res.status(201).json({ success: true, data: address, message: 'Address added successfully' });
  } catch (error) {
    logger.error('Add customer address error:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to add address' } });
  }
};

export const getCustomerAddresses = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    const addresses = await prisma.customer_addresses.findMany({
      where: { customer_id: req.user.id, is_active: true },
      orderBy: [
        { is_default: 'desc' },
        { created_at: 'asc' },
      ],
    });

    res.json({ success: true, data: addresses });
  } catch (error) {
    logger.error('Get customer addresses error:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch addresses' } });
  }
};

export const updateCustomerAddress = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }
    const { id } = req.params as { id: string };
    const { address_type, address_line1, address_line2, city, state, postal_code, latitude, longitude, is_default } = req.body;

    const existing = await prisma.customer_addresses.findFirst({
      where: { id, customer_id: req.user.id, is_active: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: 'Address not found' } });
      return;
    }

    if (is_default && !existing.is_default) {
      await prisma.customer_addresses.updateMany({
        where: { customer_id: req.user.id, is_default: true },
        data: { is_default: false },
      });
    }

    const address = await prisma.customer_addresses.update({
      where: { id },
      data: {
        address_type: address_type || undefined,
        address_line1: address_line1 || undefined,
        address_line2: address_line2 !== undefined ? address_line2 : undefined,
        city: city || undefined,
        state: state !== undefined ? state : undefined,
        postal_code: postal_code || undefined,
        latitude: latitude !== undefined ? (latitude ? Number(latitude) : null) : undefined,
        longitude: longitude !== undefined ? (longitude ? Number(longitude) : null) : undefined,
        is_default: is_default !== undefined ? is_default : undefined,
        updated_at: new Date(),
      },
    });

    res.json({ success: true, data: address, message: 'Address updated successfully' });
  } catch (error) {
    logger.error('Update customer address error:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to update address' } });
  }
};

export const deleteCustomerAddress = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }
    const { id } = req.params as { id: string };

    const existing = await prisma.customer_addresses.findFirst({
      where: { id, customer_id: req.user.id, is_active: true },
    });

    if (!existing) {
      res.status(404).json({ success: false, error: { message: 'Address not found' } });
      return;
    }

    await prisma.customer_addresses.update({
      where: { id },
      data: { is_active: false, updated_at: new Date() },
    });

    res.json({ success: true, message: 'Address deleted successfully' });
  } catch (error) {
    logger.error('Delete customer address error:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to delete address' } });
  }
};

 