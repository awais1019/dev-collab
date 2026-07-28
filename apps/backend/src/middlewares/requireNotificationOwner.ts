import type { Request, Response, NextFunction } from "express";
import { Notification } from "../models/notification.model.js";
import { AppError } from "../utils/AppError.js";

// Notification has no team chain to walk — just a direct-ownership check,
// simpler than the team-hop middlewares (requireTaskAccess etc).
export async function requireNotificationOwner(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  try {
    const notification = await Notification.findById(req.params.id);
    if (!notification) {
      return next(new AppError("Notification not found", 404));
    }

    if (notification.recipient.toString() !== req.user!.userId) {
      return next(new AppError("Forbidden", 403));
    }

    req.notification = notification;
    next();
  } catch (err) {
    next(err);
  }
}
