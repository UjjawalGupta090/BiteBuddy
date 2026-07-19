import { Router } from 'express';
import {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerStats,
  searchByLegacyId,
} from '../controllers/customer.controller';

const router = Router();

/**
 * @route   GET /api/v1/customers
 * @desc    Get all customers with pagination and filtering
 * @access  Private
 * @query   page, limit, search, segment, tier, lifecycle, city
 */
router.get('/', getCustomers);

/**
 * @route   GET /api/v1/customers/stats
 * @desc    Get customer statistics
 * @access  Private
 */
router.get('/stats', getCustomerStats);

/**
 * @route   GET /api/v1/customers/legacy/:legacyId
 * @desc    Search customer by legacy ID
 * @access  Private
 */
router.get('/legacy/:legacyId', searchByLegacyId);

/**
 * @route   GET /api/v1/customers/:id
 * @desc    Get customer by ID
 * @access  Private
 */
router.get('/:id', getCustomerById);

/**
 * @route   POST /api/v1/customers
 * @desc    Create new customer
 * @access  Private
 */
router.post('/', createCustomer);

/**
 * @route   PUT /api/v1/customers/:id
 * @desc    Update customer
 * @access  Private
 */
router.put('/:id', updateCustomer);

/**
 * @route   DELETE /api/v1/customers/:id
 * @desc    Delete customer (soft delete)
 * @access  Private
 */
router.delete('/:id', deleteCustomer);

export default router;

 
