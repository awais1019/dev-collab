import type { Request, Response, NextFunction } from "express";
import * as teamService from "../services/team.service.js";

export async function listMyTeams(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const teams = await teamService.listMyTeams(req.user!.userId);
    res.status(200).json({ teams });
  } catch (err) {
    next(err);
  }
}

export async function createTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const team = await teamService.createTeam(req.user!.userId, req.body.name);
    res.status(201).json({ team });
  } catch (err) {
    next(err);
  }
}

export async function getTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const team = await teamService.getTeamById(req.team!);
    res.status(200).json({ team });
  } catch (err) {
    next(err);
  }
}

export async function updateTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const team = await teamService.updateTeamName(req.team!, req.body.name);
    res.status(200).json({ team });
  } catch (err) {
    next(err);
  }
}

export async function addMember(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const team = await teamService.addMember(req.team!, req.body.email);
    res.status(201).json({ team });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const team = await teamService.removeMember(
      req.team!,
      req.params.userId as string,
      req.user!.userId,
    );
    res.status(200).json({ team });
  } catch (err) {
    next(err);
  }
}

export async function updateMemberRole(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const team = await teamService.updateMemberRole(
      req.team!,
      req.params.userId as string,
      req.user!.userId,
      req.body.role,
    );
    res.status(200).json({ team });
  } catch (err) {
    next(err);
  }
}

export async function deleteTeam(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    await teamService.deleteTeam(req.team!, req.user!.userId);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
