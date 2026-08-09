import { Router } from "express";
import * as commentController from "../controllers/comment.controller.js";
import { validate } from "../middlewares/validate.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireTaskAccess } from "../middlewares/requireTaskAccess.js";
import { requireCommentAccess } from "../middlewares/requireCommentAccess.js";

import { createCommentSchema, cursorQuerySchema } from "@dev-collab/shared";

// mounted at /api/tasks/:taskId/comments
export const taskCommentsRouter = Router({ mergeParams: true });
taskCommentsRouter.use(authMiddleware);
taskCommentsRouter.get(
  "/",
  requireTaskAccess("admin", "member"),
  validate(cursorQuerySchema, "query"),
  commentController.listTaskComments,
);
taskCommentsRouter.post(
  "/",
  requireTaskAccess("admin", "member"),
  validate(createCommentSchema),
  commentController.createComment,
);

// mounted at /api/comments
export const commentsRouter = Router();
commentsRouter.use(authMiddleware);
commentsRouter.delete(
  "/:id",
  requireCommentAccess("admin", "member"),
  commentController.deleteComment,
);
