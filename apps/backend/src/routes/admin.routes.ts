import { Router } from "express";
import * as adminController from "../controllers/admin.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/requireRole.middleware.js";
import { updateUserStatusSchema, cursorQuerySchema } from "@dev-collab/shared";

// mounted at /api/admin — platform-wide, gated by the GLOBAL requireRole
// middleware (JWT-only, checks User.role), NOT requireTeamRole. A platform
// admin has no automatic standing inside any team they aren't a member of;
// nothing in this router touches team-scoped middleware.
export const adminRouter = Router();
adminRouter.use(authMiddleware);
adminRouter.use(requireRole("admin"));

adminRouter.get(
  "/users",
  validate(cursorQuerySchema, "query"),
  adminController.listUsers,
);
adminRouter.patch(
  "/users/:id/status",
  validate(updateUserStatusSchema),
  adminController.updateUserStatus,
);
adminRouter.get(
  "/teams",
  validate(cursorQuerySchema, "query"),
  adminController.listTeams,
);
adminRouter.get("/stats", adminController.getStats);
