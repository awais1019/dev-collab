import { Router } from "express";
import * as notificationController from "../controllers/notification.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireNotificationOwner } from "../middlewares/requireNotificationOwner.js";

// mounted at /api/notifications
export const notificationsRouter = Router();
notificationsRouter.use(authMiddleware);
notificationsRouter.get("/", notificationController.listNotifications);
notificationsRouter.patch(
  "/:id/read",
  requireNotificationOwner,
  notificationController.markAsRead,
);
notificationsRouter.patch("/read-all", notificationController.markAllAsRead);
