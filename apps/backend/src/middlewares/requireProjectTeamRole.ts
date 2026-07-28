import type { Request, Response, NextFunction } from "express";
import { Project } from "../models/project.model.js";
import { Team } from "../models/team.model.js";
import { AppError } from "../utils/AppError.js";

export function requireProjectTeamRole(
  ...allowedRoles: Array<"admin" | "member">
) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const project = await Project.findById(
        req.params.id ?? req.params.projectId,
      );
      if (!project) {
        return next(new AppError("Project not found", 404));
      }

      const team = await Team.findById(project.team);
      if (!team) {
        // shouldn't normally happen (would mean an orphaned project), but guard anyway
        return next(new AppError("Parent team not found", 404));
      }

      const membership = team.members.find(
        (m) => m.user.toString() === req.user!.userId,
      );

      if (!membership || !allowedRoles.includes(membership.role)) {
        return next(new AppError("Forbidden", 403));
      }

      req.project = project;
      req.team = team; // also attach — controller/service may want the team too (e.g. to check admin override)
      next();
    } catch (err) {
      next(err);
    }
  };
}
