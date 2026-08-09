import type { Request, Response, NextFunction } from "express";
import * as activityService from "../services/activity.service.js";
import type { CursorQueryInput } from "@dev-collab/shared";

export async function listTaskActivity(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // validate(cursorQuerySchema, "query") already coerced/rejected these
    const { cursor, limit } = req.query as unknown as CursorQueryInput;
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
