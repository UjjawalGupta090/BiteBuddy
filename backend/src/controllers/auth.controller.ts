import { Request, Response } from 'express';
import { hashPassword, comparePassword, validatePasswordStrength } from '../utils/password.utils';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt.utils';
import logger from '../config/logger';
import getPrismaClient from '../config/database';

const prisma = getPrismaClient();

export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, full_name, role, phone } = req.body;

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

    // Check if user already exists
    const existingStaff = await prisma.staff.findUnique({
      where: { email },
    });

    if (existingStaff) {
      res.status(409).json({
        success: false,
        error: { message: 'Email already registered' },
      });
      return;
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create staff member
    const staff = await prisma.staff.create({
      data: {
        restaurant_id: process.env.DEFAULT_RESTAURANT_ID!,
        full_name,
        email,
        phone: phone || null,
        password_hash: hashedPassword,
        role: role || 'Waiter',
        is_active: true,
      },
    });

    // Generate tokens
    const accessToken = generateAccessToken({
      id: staff.id,
      email: staff.email!,
      role: staff.role,
      restaurantId: staff.restaurant_id,
    });

    const refreshToken = generateRefreshToken({
      id: staff.id,
      email: staff.email!,
      role: staff.role,
      restaurantId: staff.restaurant_id,
    });

    logger.info(`New staff registered: ${staff.email}`);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: staff.id,
          email: staff.email,
          full_name: staff.full_name,
          role: staff.role,
        },
        accessToken,
        refreshToken,
      },
      message: 'Registration successful',
    });
  } catch (error) {
    logger.error('Registration error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Registration failed' },
    });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    // Find staff member
    const staff = await prisma.staff.findUnique({
      where: { email },
    });

    if (!staff || !staff.is_active) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid credentials' },
      });
      return;
    }

    // Verify password
    const isPasswordValid = await comparePassword(password, staff.password_hash!);

    if (!isPasswordValid) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid credentials' },
      });
      return;
    }

    // Generate tokens
    const accessToken = generateAccessToken({
      id: staff.id,
      email: staff.email!,
      role: staff.role,
      restaurantId: staff.restaurant_id,
    });

    const refreshToken = generateRefreshToken({
      id: staff.id,
      email: staff.email!,
      role: staff.role,
      restaurantId: staff.restaurant_id,
    });

    // Update last login
    await prisma.staff.update({
      where: { id: staff.id },
      data: { updated_at: new Date() },
    });

    logger.info(`Staff logged in: ${staff.email}`);

    res.json({
      success: true,
      data: {
        user: {
          id: staff.id,
          email: staff.email,
          full_name: staff.full_name,
          role: staff.role,
        },
        accessToken,
        refreshToken,
      },
      message: 'Login successful',
    });
  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Login failed' },
    });
  }
};

export const refreshToken = async (req: Request, res: Response): Promise<void> => {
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
    logger.error('Token refresh error:', error);
    res.status(401).json({
      success: false,
      error: { message: 'Invalid refresh token' },
    });
  }
};

export const getProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
      });
      return;
    }

    const staff = await prisma.staff.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        full_name: true,
        email: true,
        phone: true,
        role: true,
        is_active: true,
        created_at: true,
      },
    });

    if (!staff) {
      res.status(404).json({
        success: false,
        error: { message: 'User not found' },
      });
      return;
    }

    res.json({
      success: true,
      data: staff,
    });
  } catch (error) {
    logger.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to fetch profile' },
    });
  }
};

export const changePassword = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
      });
      return;
    }

    const { currentPassword, newPassword } = req.body;

    // Get staff with password
    const staff = await prisma.staff.findUnique({
      where: { id: req.user.id },
    });

    if (!staff) {
      res.status(404).json({
        success: false,
        error: { message: 'User not found' },
      });
      return;
    }

    // Verify current password
    const isPasswordValid = await comparePassword(currentPassword, staff.password_hash!);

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
    await prisma.staff.update({
      where: { id: req.user.id },
      data: { password_hash: hashedPassword },
    });

    logger.info(`Password changed for user: ${staff.email}`);

    res.json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    logger.error('Change password error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to change password' },
    });
  }
};

 
