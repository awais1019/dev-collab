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

// extracted so it can be combined with the entity-type $or via $and below,
// rather than the two $or clauses colliding under the same filter key.
function buildCursorMatch(cursor: string) {
  const decoded = decodeCursor(cursor);
  return {
    $or: [
      { createdAt: { $lt: decoded.createdAt } },
      { createdAt: decoded.createdAt, _id: { $lt: decoded.id } },
    ],
  };
}

export async function listTaskActivity(
  taskId: string,
  cursor?: string,
  limit = DEFAULT_LIMIT,
) {
  const effectiveLimit = Math.min(limit, MAX_LIMIT);
  // Task-entity rows use the {entityType:1, entityId:1, createdAt:-1} index
  // from Day 2. Comment-entity rows (comment_added/comment_deleted) are
  // matched via metadata.task instead — that field is unindexed, a real
  // (accepted-at-this-scale) query-plan cost. This used to deliberately
  // exclude Comment rows to avoid duplicating the separate Comments panel;
  // now that Comments and Activity share one Task Detail page, that
  // reasoning no longer applies, so both entity types are included here.
  const entityMatch = {
    $or: [
      { entityType: "Task", entityId: taskId },
      { entityType: "Comment", "metadata.task": taskId },
    ],
  };

  const filter: Record<string, unknown> = cursor
    ? { $and: [entityMatch, buildCursorMatch(cursor)] }
    : entityMatch;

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
