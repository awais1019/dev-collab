import type { Request, Response, NextFunction } from "express";
import * as activityService from "../services/activity.service.js";

export async function listTaskActivity(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const cursor = req.query.cursor as string | undefined;
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const { activities, nextCursor } = await activityService.listTaskActivity(
      req.params.id! as string,
      cursor,
      limit,
    );
    res.status(200).json({ activities, nextCursor });
  } catch (err) {
    next(err);
  }
}
