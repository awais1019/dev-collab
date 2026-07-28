import type { Request, Response, NextFunction } from "express";
import { Comment } from "../models/comment.model.js";
import { Task } from "../models/task.model.js";
import { Project } from "../models/project.model.js";
import { Team } from "../models/team.model.js";
import { AppError } from "../utils/AppError.js";

// four-hop: Comment -> Task -> Project -> Team -> membership. Same shape as
// requireTaskAccess (three-hop), just resolves one level deeper.
export function requireCommentAccess(
  ...allowedRoles: Array<"admin" | "member">
) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const comment = await Comment.findById(req.params.id);
      if (!comment) {
        return next(new AppError("Comment not found", 404));
      }

      const task = await Task.findById(comment.task);
      if (!task) {
        // orphaned comment (parent task deleted) — guard anyway
        return next(new AppError("Parent task not found", 404));
      }

      const project = await Project.findById(task.project);
      if (!project) {
        return next(new AppError("Parent project not found", 404));
      }

      const team = await Team.findById(project.team);
      if (!team) {
        return next(new AppError("Parent team not found", 404));
      }

      const membership = team.members.find(
        (m) => m.user.toString() === req.user!.userId,
      );

      if (!membership || !allowedRoles.includes(membership.role)) {
        return next(new AppError("Forbidden", 403));
      }

      req.comment = comment;
      req.task = task;
      req.project = project;
      req.team = team; // service needs it for the author-or-admin check
      next();
    } catch (err) {
      next(err);
    }
  };
}
