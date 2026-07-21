import type { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import { logger } from '../config/logger.js';
export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // distinguishes expected errors from bugs/crashes
    Error.captureStackTrace(this, this.constructor);
  }
}




export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  logger.error({ err, path: req.path }, 'Unexpected error');
  res.status(500).json({ error: 'Something went wrong' });
};
