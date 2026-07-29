import { ActivityLog } from "../models/activityLog.model.js";
import type { TActivityLog } from "../models/activityLog.model.js";
import { AppError } from "../utils/AppError.js";
import type { HydratedDocument } from "mongoose";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

type TCursor = { createdAt: Date; id: string };

// same cursor shape/mechanics as notification.service.ts's listNotifications
// (most-recent-first) — an activity feed reads most naturally newest-first,
// same as Notifications, not oldest-first like Comments.
function encodeCursor(entry: HydratedDocument<TActivityLog>): string {
  const payload: TCursor = {
    createdAt: entry.createdAt,
    id: entry._id.toString(),
  };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeCursor(cursor: string): TCursor {
  try {
    const parsed = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf-8"),
    );
    return { createdAt: new Date(parsed.createdAt), id: parsed.id };
  } catch {
    throw new AppError("Invalid pagination cursor", 400);
  }
}

export async function listTaskActivity(
  taskId: string,
  cursor?: string,
  limit = DEFAULT_LIMIT,
) {
  const effectiveLimit = Math.min(limit, MAX_LIMIT);
  // uses the existing {entityType:1, entityId:1, createdAt:-1} index from
  // Day 2 — task-entity only, deliberately excludes Comment-entity rows
  // (comment_added is logged under entityType:'Comment' with the task id
  // only in metadata.task, unindexed for this lookup; comments already
  // render in the Comments panel right below this feed).
  const filter: Record<string, unknown> = {
    entityType: "Task",
    entityId: taskId,
  };

  if (cursor) {
    const decoded = decodeCursor(cursor);
    filter.$or = [
      { createdAt: { $lt: decoded.createdAt } },
      { createdAt: decoded.createdAt, _id: { $lt: decoded.id } },
    ];
  }

  const rows = await ActivityLog.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(effectiveLimit + 1);

  const hasMore = rows.length > effectiveLimit;
  const activities = hasMore ? rows.slice(0, effectiveLimit) : rows;
  const nextCursor = hasMore
    ? encodeCursor(activities[activities.length - 1]!)
    : null;

  return { activities, nextCursor };
}
