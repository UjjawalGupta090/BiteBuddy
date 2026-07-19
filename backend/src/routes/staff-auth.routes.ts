import { Router } from 'express';
import { body } from 'express-validator';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { authLimiter } from '../middleware/rateLimiter.middleware';
import { validate } from '../middleware/validation.middleware';
import * as staffAuthController from '../controllers/staff-auth.controller';

const router = Router();

// Staff registration (Admin only)
router.post(
  '/register',
  authLimiter,
  authenticate,
  authorize('Admin', 'Manager', 'superAdmin'),
  validate([
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    body('full_name').notEmpty().withMessage('Full name is required'),
    body('role').optional().isIn(['Admin', 'Manager', 'Chef', 'Waiter', 'Reception', 'Delivery Person', 'superAdmin', 'SuperAdmin']).withMessage('Invalid role'),
  ]),
  staffAuthController.registerStaff
);

// Staff login
router.post(
  '/login',
  authLimiter,
  validate([
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ]),
  staffAuthController.loginStaff
);

// Refresh staff token
router.post(
  '/refresh',
  validate([
    body('refreshToken').notEmpty().withMessage('Refresh token is required'),
  ]),
  staffAuthController.refreshStaffToken
);

// Get staff profile
router.get('/profile', authenticate, staffAuthController.getStaffProfile);

// Change staff password
router.post(
  '/change-password',
  authenticate,
  validate([
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  ]),
  staffAuthController.changeStaffPassword
);

// Reset staff password (Admin only)
router.post(
  '/reset-password',
  authenticate,
  authorize('Admin', 'Manager', 'superAdmin'),
  validate([
    body('staffId').notEmpty().withMessage('Staff ID is required'),
    body('newPassword').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
  ]),
  staffAuthController.resetStaffPassword
);

// Staff Attendance
router.post('/attendance/clock-in', authenticate, staffAuthController.clockInStaff);
router.post('/attendance/clock-out', authenticate, staffAuthController.clockOutStaff);
router.get('/attendance/status', authenticate, staffAuthController.getAttendanceStatus);

// Info endpoint
router.get('/', (_req, res) => {
  res.json({
    message: 'BiteBuddy Staff Auth Services',
    endpoints: {
      register: 'POST /register',
      login: 'POST /login',
      refresh: 'POST /refresh',
      profile: 'GET /profile',
      changePassword: 'POST /change-password',
      clockIn: 'POST /attendance/clock-in',
      clockOut: 'POST /attendance/clock-out',
      attendanceStatus: 'GET /attendance/status',
    },
  });
});

export default router;

 