import { Comment } from "../models/comment.model.js";
import type { TComment } from "../models/comment.model.js";
import type { TTeam } from "../models/team.model.js";
import type { TTask } from "../models/task.model.js";
import { ActivityLog } from "../models/activityLog.model.js";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/AppError.js";
import type { HydratedDocument } from "mongoose";
import { enqueueNotification } from "../jobs/queues/notification.queue.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

type TCursor = { createdAt: Date; id: string };

function encodeCursor(comment: HydratedDocument<TComment>): string {
  const payload: TCursor = {
    createdAt: comment.createdAt,
    id: comment._id.toString(),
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

export async function listTaskComments(
  taskId: string,
  cursor?: string,
  limit = DEFAULT_LIMIT,
) {
  const effectiveLimit = Math.min(limit, MAX_LIMIT);
  const filter: Record<string, unknown> = { task: taskId };

  if (cursor) {
    const decoded = decodeCursor(cursor);
    filter.$or = [
      { createdAt: { $gt: decoded.createdAt } },
      { createdAt: decoded.createdAt, _id: { $gt: decoded.id } },
    ];
  }

  // sort matches the existing {task:1, createdAt:1} compound index — no skip/limit paging
  const rows = await Comment.find(filter)
    .sort({ createdAt: 1, _id: 1 })
    .limit(effectiveLimit + 1);

  const hasMore = rows.length > effectiveLimit;
  const comments = hasMore ? rows.slice(0, effectiveLimit) : rows;
  const nextCursor = hasMore
    ? encodeCursor(comments[comments.length - 1]!)
    : null;

  return { comments, nextCursor };
}

export async function createComment(
  taskId: string,
  authorId: string,
  body: string,
  task: HydratedDocument<TTask>,
) {
  const comment = await Comment.create({
    task: taskId,
    author: authorId,
    body,
  });

  // no transaction here — single-document create, same reasoning as createTask:
  // this isn't a multi-collection cascade that needs atomicity, just a log write.
  const actor = await User.findById(authorId).select("name");
  await ActivityLog.create({
    entityType: "Comment",
    entityId: comment._id,
    action: "comment_added",
    actor: authorId,
    actorName: actor?.name ?? "Unknown User",
    metadata: { task: taskId },
  });

  // notify the task's assignees, excluding the comment's own author
  const recipients = task.assignees
    .map((a) => a.toString())
    .filter((id) => id !== authorId);
  for (const recipientId of recipients) {
    await enqueueNotification("new_comment", {
      recipientId,
      taskId,
      commentId: comment._id.toString(),
      authorId,
    });
  }

  return comment;
}

// author OR team-admin ONLY — deliberately narrower than Task's manage rule
// (no assignee/project-owner path; comments are personal).
function assertCanManageComment(
  comment: HydratedDocument<TComment>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  const isAuthor = comment.author.toString() === requestingUserId;
  const membership = team.members.find(
    (m) => m.user.toString() === requestingUserId,
  );
  const isTeamAdmin = membership?.role === "admin";

  if (!isAuthor && !isTeamAdmin) {
    throw new AppError(
      "Only the comment author or a team admin can delete this comment",
      403,
    );
  }
}

export async function deleteComment(
  comment: HydratedDocument<TComment>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  assertCanManageComment(comment, team, requestingUserId);

  // captured before deleteOne() removes the document — mirrors
  // deleteAttachment's "read what you need, then delete" ordering.
  const taskId = comment.task.toString();

  await comment.deleteOne();

  // same non-transactional single-write pattern as comment_added.
  const actor = await User.findById(requestingUserId).select("name");
  await ActivityLog.create({
    entityType: "Comment",
    entityId: comment._id,
    action: "comment_deleted",
    actor: requestingUserId,
    actorName: actor?.name ?? "Unknown User",
    metadata: { task: taskId },
  });
}
