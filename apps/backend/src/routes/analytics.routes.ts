import { Router } from "express";
import * as analyticsController from "../controllers/analytics.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireTeamRole } from "../middlewares/requireTeamRole.middleware.js";

// mounted at /api/teams/:teamId/analytics
export const teamAnalyticsRouter = Router({ mergeParams: true });
teamAnalyticsRouter.use(authMiddleware);
teamAnalyticsRouter.get(
  "/",
  requireTeamRole("admin", "member"),
  analyticsController.getTeamAnalytics,
);
