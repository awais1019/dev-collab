import type { Request, Response, NextFunction } from "express";
import * as analyticsService from "../services/analytics.service.js";

export async function getTeamAnalytics(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // requireTeamRole already attached the full team doc — its _id is a
    // real ObjectId, so no manual string->ObjectId cast is needed for the
    // aggregation $match stages in the service.
    const analytics = await analyticsService.getTeamAnalytics(req.team!._id);
    res.status(200).json({ analytics });
  } catch (err) {
    next(err);
  }
}
