import type { Request, Response, NextFunction } from 'express';
import * as projectService from '../services/project.service.js';

export async function listTeamProjects(req: Request, res: Response, next: NextFunction) {
  try {
    const includeArchived = req.query.includeArchived === 'true';
    const projects = await projectService.listTeamProjects(req.params.teamId! as string, includeArchived);
    res.status(200).json({ projects });
  } catch (err) {
    next(err);
  }
}

export async function createProject(req: Request, res: Response, next: NextFunction) {
  try {
    const project = await projectService.createProject(
      req.params.teamId! as string,
      req.user!.userId,
      req.body.title,
      req.body.description
    );
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
}

export async function getProject(req: Request, res: Response, next: NextFunction) {
  try {
    const project = await projectService.getProjectById(req.project!);
    res.status(200).json({ project });
  } catch (err) {
    next(err);
  }
}

export async function updateProject(req: Request, res: Response, next: NextFunction) {
  try {
    const project = await projectService.updateProject(
      req.project!,
      req.team!,
      req.user!.userId,
      req.body
    );
    res.status(200).json({ project });
  } catch (err) {
    next(err);
  }
}

export async function archiveProject(req: Request, res: Response, next: NextFunction) {
  try {
    const project = await projectService.archiveProject(req.project!, req.team!, req.user!.userId);
    res.status(200).json({ project });
  } catch (err) {
    next(err);
  }
}