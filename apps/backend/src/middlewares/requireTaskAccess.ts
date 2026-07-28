import type { Request, Response, NextFunction } from "express";
import { Task } from "../models/task.model.js";
import { Project } from "../models/project.model.js";
import { Team } from "../models/team.model.js";
import { AppError } from "../utils/AppError.js";

// three-hop: Task -> Project -> Team -> membership. Same shape as
// requireProjectTeamRole (two-hop), just resolves one level deeper.
export function requireTaskAccess(...allowedRoles: Array<"admin" | "member">) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const task = await Task.findById(req.params.id ?? req.params.taskId);
      if (!task) {
        return next(new AppError("Task not found", 404));
      }

      const project = await Project.findById(task.project);
      if (!project) {
        // orphaned task (parent project deleted) — guard anyway
        return next(new AppError("Parent project not found", 404));
      }

      const team = await Team.findById(project.team);
      if (!team) {
        // orphaned project, same guard as requireProjectTeamRole
        return next(new AppError("Parent team not found", 404));
      }

      const membership = team.members.find(
        (m) => m.user.toString() === req.user!.userId,
      );

      if (!membership || !allowedRoles.includes(membership.role)) {
        return next(new AppError("Forbidden", 403));
      }

      req.task = task;
      req.project = project;
      req.team = team; // controller/service may need it (e.g. assignee validation against team.members)
      next();
    } catch (err) {
      next(err);
    }
  };
}
