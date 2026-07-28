import type { Request, Response, NextFunction, RequestHandler } from "express";
import multer from "multer";
import { AppError } from "../utils/AppError.js";

// wraps a multer middleware so a thrown MulterError (e.g. LIMIT_FILE_SIZE)
// becomes a proper AppError(..., 400) instead of leaking a raw 500 — mirrors
// what validate.middleware.ts does for Zod errors.
export function handleMulterUpload(uploadMiddleware: RequestHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    uploadMiddleware(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        return next(new AppError(err.message, 400));
      }
      if (err) {
        return next(err);
      }
      next();
    });
  };
}
