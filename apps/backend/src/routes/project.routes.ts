import { Router } from "express";
import * as projectController from "../controllers/project.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireTeamRole } from "../middlewares/requireTeamRole.middleware.js";

import {
  createProjectSchema,
  updateProjectSchema,
  listProjectsQuerySchema,
} from "@dev-collab/shared";
import { requireProjectTeamRole } from "../middlewares/requireProjectTeamRole.js";

// mounted at /api/teams/:teamId/projects
export const teamProjectsRouter = Router({ mergeParams: true });
teamProjectsRouter.use(authMiddleware);
teamProjectsRouter.get(
  "/",
  requireTeamRole("admin", "member"),
  validate(listProjectsQuerySchema, "query"),
  projectController.listTeamProjects,
);
teamProjectsRouter.post(
  "/",
  requireTeamRole("admin", "member"),
  validate(createProjectSchema),
  projectController.createProject,
);

// mounted at /api/projects
export const projectsRouter = Router();
projectsRouter.use(authMiddleware);
projectsRouter.get(
  "/:id",
  requireProjectTeamRole("admin", "member"),
  projectController.getProject,
);
projectsRouter.patch(
  "/:id",
  requireProjectTeamRole("admin", "member"),
  validate(updateProjectSchema),
  projectController.updateProject,
);
projectsRouter.delete(
  "/:id",
  requireProjectTeamRole("admin", "member"),
  projectController.archiveProject,
);
