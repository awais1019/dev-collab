import type { Request, Response, NextFunction } from "express";
import path from "node:path";
import * as taskService from "../services/task.service.js";
import { AppError } from "../utils/AppError.js";
import type { ListTasksQuery } from "@dev-collab/shared";

export async function listProjectTasks(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await taskService.listProjectTasks(
      req.params.projectId! as string,
      req.query as unknown as ListTasksQuery,
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function createTask(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await taskService.createTask(
      req.params.projectId! as string,
      req.project!,
      req.team!,
      req.body,
      req.user!.userId,
    );
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function getTask(req: Request, res: Response, next: NextFunction) {
  try {
    const task = await taskService.getTaskById(req.task!);
    res.status(200).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function updateTask(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await taskService.updateTask(
      req.task!,
      req.project!,
      req.team!,
      req.user!.userId,
      req.body,
    );
    res.status(200).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function updateTaskStatus(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await taskService.updateTaskStatus(
      req.task!,
      req.body.status,
      req.user!.userId,
    );
    res.status(200).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function updateTaskAssignees(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await taskService.updateTaskAssignees(
      req.task!,
      req.project!,
      req.body.assignees,
      req.team!,
      req.user!.userId,
    );
    res.status(200).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    await taskService.deleteTask(
      req.task!,
      req.project!,
      req.team!,
      req.user!.userId,
    );
    res.status(200).json({ message: "Task deleted" });
  } catch (err) {
    next(err);
  }
}

export async function uploadAttachment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.file) {
      throw new AppError("No file uploaded", 400);
    }
    const task = await taskService.addAttachment(
      req.task!,
      req.file,
      req.user!.userId,
    );
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function downloadAttachment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const attachment = taskService.getAttachment(
      req.task!,
      req.params.attachmentId! as string,
    );
    const filePath = path.join(
      process.cwd(),
      "uploads",
      "tasks",
      req.task!._id.toString(),
      attachment.filename,
    );
    res.download(filePath, attachment.originalName);
  } catch (err) {
    next(err);
  }
}

export async function deleteAttachment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const task = await taskService.deleteAttachment(
      req.task!,
      req.project!,
      req.team!,
      req.params.attachmentId! as string,
      req.user!.userId,
    );
    res.status(200).json({ task });
  } catch (err) {
    next(err);
  }
}
