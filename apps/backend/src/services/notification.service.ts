import { Notification } from "../models/notification.model.js";
import type { TNotification } from "../models/notification.model.js";
import { AppError } from "../utils/AppError.js";
import type { HydratedDocument } from "mongoose";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

type TCursor = { createdAt: Date; id: string };

// same cursor shape as comment.service.ts, but this list is most-recent-first
// (comments are oldest-first) — so the sort direction and cursor comparison
// are both flipped relative to that pattern.
function encodeCursor(notification: HydratedDocument<TNotification>): string {
  const payload: TCursor = {
    createdAt: notification.createdAt,
    id: notification._id.toString(),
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

export async function listNotifications(
  userId: string,
  cursor?: string,
  limit = DEFAULT_LIMIT,
) {
  const effectiveLimit = Math.min(limit, MAX_LIMIT);
  // uses the existing {recipient:1, read:1} index — recipient is the leading
  // field, so this is still an efficient index-prefix scan even though this
  // particular query doesn't filter on `read`
  const filter: Record<string, unknown> = { recipient: userId };

  if (cursor) {
    const decoded = decodeCursor(cursor);
    filter.$or = [
      { createdAt: { $lt: decoded.createdAt } },
      { createdAt: decoded.createdAt, _id: { $lt: decoded.id } },
    ];
  }

  const rows = await Notification.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(effectiveLimit + 1);

  const hasMore = rows.length > effectiveLimit;
  const notifications = hasMore ? rows.slice(0, effectiveLimit) : rows;
  const nextCursor = hasMore
    ? encodeCursor(notifications[notifications.length - 1]!)
    : null;

  return { notifications, nextCursor };
}

export async function markAsRead(
  notification: HydratedDocument<TNotification>,
) {
  notification.read = true;
  await notification.save();
  return notification;
}

export async function markAllAsRead(userId: string) {
  await Notification.updateMany(
    { recipient: userId, read: false },
    { read: true },
  );
}
