import type { Request, Response, NextFunction } from "express";
import * as notificationService from "../services/notification.service.js";

export async function listNotifications(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const cursor = req.query.cursor as string | undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const { notifications, nextCursor } =
      await notificationService.listNotifications(
        req.user!.userId,
        cursor,
        limit,
      );
    res.status(200).json({ notifications, nextCursor });
  } catch (err) {
    next(err);
  }
}

export async function markAsRead(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const notification = await notificationService.markAsRead(
      req.notification!,
    );
    res.status(200).json({ notification });
  } catch (err) {
    next(err);
  }
}

export async function markAllAsRead(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    await notificationService.markAllAsRead(req.user!.userId);
    res.status(200).json({ message: "All notifications marked as read" });
  } catch (err) {
    next(err);
  }
}
