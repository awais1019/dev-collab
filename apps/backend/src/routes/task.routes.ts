import { Router } from "express";
import * as taskController from "../controllers/task.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireProjectTeamRole } from "../middlewares/requireProjectTeamRole.js";
import { requireTaskAccess } from "../middlewares/requireTaskAccess.js";

import {
  createTaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
  updateTaskAssigneesSchema,
} from "@dev-collab/shared";

// mounted at /api/projects/:projectId/tasks
export const projectTasksRouter = Router({ mergeParams: true });
projectTasksRouter.use(authMiddleware);
projectTasksRouter.get(
  "/",
  requireProjectTeamRole("admin", "member"),
  taskController.listProjectTasks,
);
projectTasksRouter.post(
  "/",
  requireProjectTeamRole("admin", "member"),
  validate(createTaskSchema),
  taskController.createTask,
);

// mounted at /api/tasks
export const tasksRouter = Router();
tasksRouter.use(authMiddleware);
tasksRouter.get(
  "/:id",
  requireTaskAccess("admin", "member"),
  taskController.getTask,
);
tasksRouter.patch(
  "/:id",
  requireTaskAccess("admin", "member"),
  validate(updateTaskSchema),
  taskController.updateTask,
);
tasksRouter.patch(
  "/:id/status",
  requireTaskAccess("admin", "member"),
  validate(updateTaskStatusSchema),
  taskController.updateTaskStatus,
);
tasksRouter.patch(
  "/:id/assignees",
  requireTaskAccess("admin", "member"),
  validate(updateTaskAssigneesSchema),
  taskController.updateTaskAssignees,
);
tasksRouter.delete(
  "/:id",
  requireTaskAccess("admin", "member"),
  taskController.deleteTask,
);
