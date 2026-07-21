import rateLimit from 'express-rate-limit';
import type { Request, Response, NextFunction } from 'express';

const realLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Too many attempts, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

export function authRateLimiter(req: Request, res: Response, next: NextFunction) {
  if (process.env.NODE_ENV === 'test') {
    return next(); // skip rate limiting entirely during automated tests
  }
  return realLimiter(req, res, next);
}