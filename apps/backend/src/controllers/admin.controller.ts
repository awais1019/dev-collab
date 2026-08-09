import type { Request, Response, NextFunction } from "express";
import * as adminService from "../services/admin.service.js";
import type { CursorQueryInput } from "@dev-collab/shared";

export async function listUsers(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // validate(cursorQuerySchema, "query") already coerced/rejected these
    const { cursor, limit } = req.query as unknown as CursorQueryInput;
    const { users, nextCursor } = await adminService.listUsers(cursor, limit);
    res.status(200).json({ users, nextCursor });
  } catch (err) {
    next(err);
  }
}

export async function updateUserStatus(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = await adminService.updateUserStatus(
      req.user!.userId,
      req.params.id! as string,
      req.body.isActive,
    );
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function listTeams(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // validate(cursorQuerySchema, "query") already coerced/rejected these
    const { cursor, limit } = req.query as unknown as CursorQueryInput;
    const { teams, nextCursor } = await adminService.listTeams(cursor, limit);
    res.status(200).json({ teams, nextCursor });
  } catch (err) {
    next(err);
  }
}

export async function getStats(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const stats = await adminService.getStats();
    res.status(200).json({ stats });
  } catch (err) {
    next(err);
  }
}
