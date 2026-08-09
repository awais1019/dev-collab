import type { Request, Response, NextFunction } from "express";
import * as commentService from "../services/comment.service.js";
import type { CursorQueryInput } from "@dev-collab/shared";

export async function listTaskComments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // validate(cursorQuerySchema, "query") already coerced/rejected these
    const { cursor, limit } = req.query as unknown as CursorQueryInput;
    const { comments, nextCursor } = await commentService.listTaskComments(
      req.params.taskId! as string,
      cursor,
      limit,
    );
    res.status(200).json({ comments, nextCursor });
  } catch (err) {
    next(err);
  }
}

export async function createComment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const comment = await commentService.createComment(
      req.params.taskId! as string,
      req.user!.userId,
      req.body.body,
      req.task!,
    );
    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
}

export async function deleteComment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    await commentService.deleteComment(
      req.comment!,
      req.team!,
      req.user!.userId,
    );
    res.status(200).json({ message: "Comment deleted" });
  } catch (err) {
    next(err);
  }
}
