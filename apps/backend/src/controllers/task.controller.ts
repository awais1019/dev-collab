import type { Request, Response, NextFunction } from "express";
import * as taskService from "../services/task.service.js";

export async function listProjectTasks(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const status = req.query.status as string | undefined;
    const tasks = await taskService.listProjectTasks(
      req.params.projectId! as string,
      status,
    );
    res.status(200).json({ tasks });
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
      req.team!,
      req.body,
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
