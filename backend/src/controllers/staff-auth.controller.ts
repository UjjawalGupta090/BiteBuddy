import { Request, Response } from 'express';
import { hashPassword, comparePassword, validatePasswordStrength } from '../utils/password.utils';
import { generateAccessToken, generateRefreshToken } from '../utils/jwt.utils';
import logger from '../config/logger';
import getPrismaClient, { pool } from '../config/database';

const prisma = getPrismaClient();

export const registerStaff = async (req: Request, res: Response): Promise<void> => {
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

    // Check if staff already exists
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
    logger.error('Staff registration error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Registration failed' },
    });
  }
};

export const loginStaff = async (req: Request, res: Response): Promise<void> => {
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
    logger.error('Staff login error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Login failed' },
    });
  }
};

export const refreshStaffToken = async (req: Request, res: Response): Promise<void> => {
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

    // Verify it's a staff token (not customer)
    if (decoded.role === 'customer') {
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
    logger.error('Staff token refresh error:', error);
    res.status(401).json({
      success: false,
      error: { message: 'Invalid refresh token' },
    });
  }
};

export const getStaffProfile = async (req: Request, res: Response): Promise<void> => {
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
        employee_id: true,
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

    const staffData = {
      ...staff,
      employee_id: staff.employee_id || `EMP-${staff.id.substring(0, 8).toUpperCase()}`
    };

    res.json({
      success: true,
      data: staffData,
    });
  } catch (error) {
    logger.error('Get staff profile error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to fetch profile' },
    });
  }
};

export const changeStaffPassword = async (req: Request, res: Response): Promise<void> => {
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

    logger.info(`Password changed for staff: ${staff.email}`);

    res.json({
      success: true,
      message: 'Password changed successfully',
    });
  } catch (error) {
    logger.error('Change staff password error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to change password' },
    });
  }
};

// Change staff password helper completed
export const changeStaffPasswordHelper = () => {};

// POST /api/v1/auth/staff/attendance/clock-in
export const clockInStaff = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    // Check if already clocked in (has an active record with clock_out IS NULL)
    const activeAttendance = await pool.query(
      'SELECT id FROM staff_attendance WHERE staff_id = $1 AND clock_out IS NULL',
      [req.user.id]
    );

    if (activeAttendance.rows.length > 0) {
      res.status(400).json({ success: false, error: { message: 'Already clocked in' } });
      return;
    }

    // Insert new attendance record
    const result = await pool.query(
      "INSERT INTO staff_attendance (staff_id, clock_in, attendance_status) VALUES ($1, CURRENT_TIMESTAMP, 'Active') RETURNING *",
      [req.user.id]
    );

    logger.info(`Staff ${req.user.email} clocked in`);
    res.status(201).json({
      success: true,
      data: result.rows[0],
      message: 'Clocked in successfully',
    });
  } catch (error) {
    logger.error('Clock in error:', error);
    res.status(500).json({ success: false, error: { message: 'Clock in failed' } });
  }
};

// POST /api/v1/auth/staff/attendance/clock-out
export const clockOutStaff = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    // Check if clocked in
    const activeAttendance = await pool.query(
      'SELECT id, clock_in FROM staff_attendance WHERE staff_id = $1 AND clock_out IS NULL',
      [req.user.id]
    );

    if (activeAttendance.rows.length === 0) {
      res.status(400).json({ success: false, error: { message: 'Not clocked in' } });
      return;
    }

    const attendanceId = activeAttendance.rows[0].id;
    const clockIn = new Date(activeAttendance.rows[0].clock_in);
    const clockOut = new Date();

    // Calculate difference in milliseconds and convert to hours
    const diffMs = clockOut.getTime() - clockIn.getTime();
    const diffHours = diffMs / (1000 * 60 * 60);

    // Less than 4 hours is Half Day, 4 hours or more is Full Day
    const attendanceStatus = diffHours < 4 ? 'Half Day' : 'Full Day';

    // Update clock_out and status
    const result = await pool.query(
      'UPDATE staff_attendance SET clock_out = $1, attendance_status = $2 WHERE id = $3 RETURNING *',
      [clockOut, attendanceStatus, attendanceId]
    );

    logger.info(`Staff ${req.user.email} clocked out. Duration: ${diffHours.toFixed(2)}h. Status: ${attendanceStatus}`);
    res.json({
      success: true,
      data: result.rows[0],
      message: 'Clocked out successfully',
    });
  } catch (error) {
    logger.error('Clock out error:', error);
    res.status(500).json({ success: false, error: { message: 'Clock out failed' } });
  }
};

// GET /api/v1/auth/staff/attendance/status
export const getAttendanceStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, error: { message: 'Authentication required' } });
      return;
    }

    // Check clock in status
    const current = await pool.query(
      'SELECT * FROM staff_attendance WHERE staff_id = $1 AND clock_out IS NULL ORDER BY clock_in DESC LIMIT 1',
      [req.user.id]
    );

    // Get last 5 records
    const history = await pool.query(
      'SELECT * FROM staff_attendance WHERE staff_id = $1 ORDER BY clock_in DESC LIMIT 5',
      [req.user.id]
    );

    res.json({
      success: true,
      data: {
        isClockedIn: current.rows.length > 0,
        currentRecord: current.rows[0] || null,
        history: history.rows,
      },
    });
  } catch (error) {
    logger.error('Get attendance status error:', error);
    res.status(500).json({ success: false, error: { message: 'Failed to fetch attendance status' } });
  }
};

export const resetStaffPassword = async (req: Request, res: Response): Promise<void> => {
  try {
    const { staffId, newPassword } = req.body;

    if (!staffId || !newPassword) {
      res.status(400).json({
        success: false,
        error: { message: 'Missing staffId or newPassword' },
      });
      return;
    }

    // Validate password strength
    const passwordValidation = validatePasswordStrength(newPassword);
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

    // Hash and update password
    const hashedPassword = await hashPassword(newPassword);
    const updatedStaff = await prisma.staff.update({
      where: { id: staffId },
      data: { password_hash: hashedPassword },
    });

    logger.info(`Password reset by Admin for staff: ${updatedStaff.email}`);

    res.json({
      success: true,
      message: 'Password reset successfully',
    });
  } catch (error) {
    logger.error('Admin reset staff password error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Failed to reset password' },
    });
  }
};