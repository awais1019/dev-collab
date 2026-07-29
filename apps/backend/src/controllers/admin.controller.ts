import type { Request, Response, NextFunction } from "express";
import * as adminService from "../services/admin.service.js";

export async function listUsers(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const cursor = req.query.cursor as string | undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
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
    const cursor = req.query.cursor as string | undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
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
