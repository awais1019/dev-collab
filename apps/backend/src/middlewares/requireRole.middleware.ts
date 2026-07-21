import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError.js';

export function requireRole(...allowedRoles: Array<'user' | 'admin'>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden', 403));
    }
    next();
  };
}