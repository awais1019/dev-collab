import { Router } from "express";
import * as taskController from "../controllers/task.controller.js";
import * as activityController from "../controllers/activity.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireProjectTeamRole } from "../middlewares/requireProjectTeamRole.js";
import { requireTaskAccess } from "../middlewares/requireTaskAccess.js";
import { handleMulterUpload } from "../middlewares/handleMulterUpload.js";
import { taskAttachmentUpload } from "../config/multer.js";

import {
  createTaskSchema,
  updateTaskSchema,
  updateTaskStatusSchema,
  updateTaskAssigneesSchema,
  listTasksQuerySchema,
  cursorQuerySchema,
} from "@dev-collab/shared";

// mounted at /api/projects/:projectId/tasks
export const projectTasksRouter = Router({ mergeParams: true });
projectTasksRouter.use(authMiddleware);
projectTasksRouter.get(
  "/",
  requireProjectTeamRole("admin", "member"),
  validate(listTasksQuerySchema, "query"),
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

// activity — read-only, same permission as viewing the task itself
tasksRouter.get(
  "/:id/activity",
  requireTaskAccess("admin", "member"),
  validate(cursorQuerySchema, "query"),
  activityController.listTaskActivity,
);

// attachments — any team member can upload/download; delete is narrowed
// further inside task.service.ts via assertCanManageTask, same two-layer
// pattern as PATCH/DELETE /:id above
tasksRouter.post(
  "/:id/attachments",
  requireTaskAccess("admin", "member"),
  handleMulterUpload(taskAttachmentUpload.single("file")),
  taskController.uploadAttachment,
);
tasksRouter.get(
  "/:id/attachments/:attachmentId",
  requireTaskAccess("admin", "member"),
  taskController.downloadAttachment,
);
tasksRouter.delete(
  "/:id/attachments/:attachmentId",
  requireTaskAccess("admin", "member"),
  taskController.deleteAttachment,
);
