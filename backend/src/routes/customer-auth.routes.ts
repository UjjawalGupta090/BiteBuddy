import { Router } from 'express';
import { body } from 'express-validator';
import { authenticate } from '../middleware/auth.middleware';
import { authLimiter } from '../middleware/rateLimiter.middleware';
import { validate } from '../middleware/validation.middleware';
import * as customerAuthController from '../controllers/customer-auth.controller';

const router = Router();

// Customer registration
router.post(
  '/register',
  authLimiter,
  validate([
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    body('full_name').notEmpty().withMessage('Full name is required'),
    body('mobile').optional().isMobilePhone('any').withMessage('Valid mobile number required'),
  ]),
  customerAuthController.registerCustomer
);

// Customer login
router.post(
  '/login',
  authLimiter,
  validate([
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ]),
  customerAuthController.loginCustomer
);

// Refresh customer token
router.post(
  '/refresh',
  validate([
    body('refreshToken').notEmpty().withMessage('Refresh token is required'),
  ]),
  customerAuthController.refreshCustomerToken
);

// Get customer profile
router.get('/profile', authenticate, customerAuthController.getCustomerProfile);

// Update customer profile
router.put(
  '/profile',
  authenticate,
  validate([
    body('full_name').optional().notEmpty().withMessage('Full name cannot be empty'),
    body('mobile').optional().isMobilePhone('any').withMessage('Valid mobile number required'),
    body('date_of_birth').optional().isISO8601().withMessage('Valid date required'),
  ]),
  customerAuthController.updateCustomerProfile
);

// Change customer password
router.post(
  '/change-password',
  authenticate,
  validate([
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters'),
  ]),
  customerAuthController.changeCustomerPassword
);

// Customer addresses CRUD
router.get('/addresses', authenticate, customerAuthController.getCustomerAddresses);
router.post('/addresses', authenticate, customerAuthController.addCustomerAddress);
router.put('/addresses/:id', authenticate, customerAuthController.updateCustomerAddress);
router.delete('/addresses/:id', authenticate, customerAuthController.deleteCustomerAddress);

// Info endpoint
router.get('/', (_req, res) => {
  res.json({
    message: 'BiteBuddy Customer Auth & Address Services',
    endpoints: {
      register: 'POST /register',
      login: 'POST /login',
      refresh: 'POST /refresh',
      profile: 'GET /profile',
      updateProfile: 'PUT /profile',
      changePassword: 'POST /change-password',
      addresses: {
        list: 'GET /addresses',
        create: 'POST /addresses',
        update: 'PUT /addresses/:id',
        delete: 'DELETE /addresses/:id'
      }
    },
  });
});

export default router;

 