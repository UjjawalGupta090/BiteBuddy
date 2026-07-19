import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt.utils';
import logger from '../config/logger';

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: { message: 'No token provided' },
      });
      return;
    }

    const token = authHeader.substring(7);

    try {
      const decoded = verifyToken(token);
      req.user = decoded;
      next();
    } catch (error) {
      res.status(401).json({
        success: false,
        error: { message: 'Invalid or expired token' },
      });
      return;
    }
  } catch (error) {
    logger.error('Authentication error:', error);
    res.status(500).json({
      success: false,
      error: { message: 'Authentication failed' },
    });
  }
};

const getRoleWeight = (role: string): number => {
  const normalized = role.toLowerCase().replace(/[\s_-]+/g, '');
  if (normalized === 'superadmin') return 100;
  if (normalized === 'admin' || normalized === 'manager') return 80;
  if (normalized === 'chef') return 60;
  if (normalized === 'reception' || normalized === 'receptionist') return 40;
  if (normalized === 'waiter') return 20;
  if (normalized === 'deliveryperson' || normalized === 'delivery') return 10;
  return 0;
};

export const authorize = (...allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: { message: 'Authentication required' },
      });
      return;
    }

    const userRole = req.user.role || '';
    const userRoleLower = userRole.toLowerCase();
    
    // 1. Check direct match (case-insensitive)
    const hasDirectMatch = allowedRoles.some(
      r => r.toLowerCase() === userRoleLower
    );

    if (hasDirectMatch) {
      next();
      return;
    }

    // 2. Check hierarchy weights
    const userWeight = getRoleWeight(userRole);
    
    const hasHierarchicalAccess = allowedRoles.some(r => {
      const allowedWeight = getRoleWeight(r);
      return allowedWeight > 0 && userWeight >= allowedWeight;
    });

    if (hasHierarchicalAccess) {
      next();
      return;
    }

    res.status(403).json({
      success: false,
      error: { message: 'Insufficient permissions' },
    });
  };
};

export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      try {
        const decoded = verifyToken(token);
        req.user = decoded;
      } catch (error) {
        // Token invalid but continue without user
        logger.warn('Invalid token in optional auth');
      }
    }

    next();
  } catch (error) {
    logger.error('Optional auth error:', error);
    next();
  }
};

 
