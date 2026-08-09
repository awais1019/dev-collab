import { Router } from "express";
import * as notificationController from "../controllers/notification.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireNotificationOwner } from "../middlewares/requireNotificationOwner.js";
import { validate } from "../middlewares/validate.middleware.js";
import { cursorQuerySchema } from "@dev-collab/shared";

// mounted at /api/notifications
export const notificationsRouter = Router();
notificationsRouter.use(authMiddleware);
notificationsRouter.get(
  "/",
  validate(cursorQuerySchema, "query"),
  notificationController.listNotifications,
);
notificationsRouter.patch(
  "/:id/read",
  requireNotificationOwner,
  notificationController.markAsRead,
);
notificationsRouter.patch("/read-all", notificationController.markAllAsRead);
