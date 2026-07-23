import type { Request, Response, NextFunction } from "express";
import { Team } from "../models/team.model.js";
import { AppError } from "../utils/AppError.js";

export function requireTeamRole(...allowedRoles: Array<"admin" | "member">) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const teamId = req.params.id ?? req.params.teamId;
      const team = await Team.findById(teamId);
      if (!team) {
        return next(new AppError("Team not found", 404));
      }

      const membership = team.members.find(
        (m) => m.user.toString() === req.user!.userId,
      );

      if (!membership) {
        return next(new AppError("Not a member of this team", 403));
      }

      if (!allowedRoles.includes(membership.role)) {
        return next(new AppError("Forbidden", 403));
      }

      req.team = team; // attach so the controller doesn't refetch
      next();
    } catch (err) {
      next(err);
    }
  };
}
