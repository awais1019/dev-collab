import mongoose, { Types } from "mongoose";
import type { HydratedDocument } from "mongoose";
import fs from "node:fs";
import path from "node:path";
import { Task } from "../models/task.model.js";
import type { TTask } from "../models/task.model.js";
import type { TTeam } from "../models/team.model.js";
import type { TProject } from "../models/project.model.js";
import { ActivityLog } from "../models/activityLog.model.js";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/AppError.js";
import { enqueueNotification } from "../jobs/queues/notification.queue.js";
import { logger } from "../config/logger.js";
import type { ListTasksQuery } from "@dev-collab/shared";
import { escapeRegExp } from "../utils/escapeRegExp.js";

export async function listProjectTasks(
  projectId: string,
  query: ListTasksQuery,
) {
  const { search, page, pageSize, sortBy, sortOrder, status } = query;

  // Same aggregation-pipeline shape as team.service.ts's listMyTeams /
  // project.service.ts's listTeamProjects: $lookup (not $group) for
  // commentCount, since $lookup always returns an array — empty if no
  // matching comments — so $size correctly yields 0 with no omission risk.
  // attachmentCount needs no $lookup at all — attachments are already
  // embedded on the Task document, so $size reads it directly. Some tasks
  // predate the attachments field entirely (pre-Day-13 seed data) and have
  // no `attachments` key at all — $size throws on a missing field (only
  // accepts an actual array), so $ifNull defaults it to [] first.
  const skip = (page - 1) * pageSize;
  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const sortField =
    sortBy === "title" || sortBy === "priority" || sortBy === "dueDate"
      ? sortBy
      : "createdAt";

  const pipeline: mongoose.PipelineStage[] = [
    {
      $match: {
        project: new mongoose.Types.ObjectId(projectId),
        ...(status ? { status } : {}),
      },
    },
    {
      $lookup: {
        from: "comments",
        localField: "_id",
        foreignField: "task",
        as: "commentDocs",
      },
    },
    {
      $addFields: {
        commentCount: { $size: "$commentDocs" },
        attachmentCount: { $size: { $ifNull: ["$attachments", []] } },
      },
    },
  ];

  if (search) {
    const pattern = { $regex: escapeRegExp(search), $options: "i" };
    pipeline.push({
      $match: { $or: [{ title: pattern }, { description: pattern }] },
    });
  }

  pipeline.push(
    { $sort: { [sortField]: sortDirection } },
    {
      $facet: {
        data: [
          { $skip: skip },
          { $limit: pageSize },
          {
            $project: {
              title: 1,
              description: 1,
              project: 1,
              assignees: 1,
              status: 1,
              priority: 1,
              dueDate: 1,
              commentCount: 1,
              attachmentCount: 1,
              createdAt: 1,
              updatedAt: 1,
            },
          },
        ],
        totalCount: [{ $count: "count" }],
      },
    },
  );

  type FacetResult = {
    data: Array<{
      _id: mongoose.Types.ObjectId;
      title: string;
      description?: string;
      project: mongoose.Types.ObjectId;
      assignees: mongoose.Types.ObjectId[];
      status: "todo" | "in-progress" | "done";
      priority: number;
      dueDate?: Date;
      commentCount: number;
      attachmentCount: number;
      createdAt: Date;
      updatedAt: Date;
    }>;
    totalCount: Array<{ count: number }>;
  };

  const [result] = await Task.aggregate<FacetResult>(pipeline);
  const rawTasks = result?.data ?? [];
  const total = result?.totalCount[0]?.count ?? 0;

  return {
    tasks: rawTasks.map((t) => ({
      _id: t._id.toString(),
      title: t.title,
      description: t.description,
      project: t.project.toString(),
      assignees: t.assignees.map((a) => a.toString()),
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate?.toISOString(),
      commentCount: t.commentCount,
      attachmentCount: t.attachmentCount,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  };
}

function assertAssigneesAreTeamMembers(
  assignees: string[],
  team: HydratedDocument<TTeam>,
) {
  for (const userId of assignees) {
    const isMember = team.members.some((m) => m.user.toString() === userId);
    if (!isMember) {
      throw new AppError(
        `User ${userId} is not a member of this task's team`,
        400,
      );
    }
  }
}

export async function createTask(
  projectId: string,
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  input: {
    title: string;
    description?: string;
    assignees?: string[];
    priority?: number;
    dueDate?: Date;
  },
  requestingUserId: string,
) {
  if (input.assignees?.length) {
    // assigning at creation time is the same privileged action as
    // updateTaskAssignees — gate it the same way, before the membership
    // check (403 before 400: don't tell an unauthorized caller whether
    // their target is a valid team member).
    assertCanAdministerTask(project, team, requestingUserId);
    assertAssigneesAreTeamMembers(input.assignees, team);
  }

  const task = await Task.create({
    title: input.title,
    description: input.description,
    project: projectId,
    assignees: input.assignees ?? [],
    priority: input.priority,
    dueDate: input.dueDate,
  });

  // no transaction — single-document create, same reasoning as
  // comment.service.ts's createComment: not a multi-collection cascade
  // that needs atomicity, just a log write after the fact.
  const actor = await User.findById(requestingUserId).select("name");
  await ActivityLog.create({
    entityType: "Task",
    entityId: task._id,
    action: "task.created",
    actor: requestingUserId,
    actorName: actor?.name ?? "Unknown User",
    metadata: {},
  });

  // mirrors updateTaskAssignees: assigning someone notifies them, enqueued
  // after the DB writes (BullMQ isn't transactional with Mongo). At
  // creation there's no previous assignee set to diff against — every
  // assignee is new. No self-exclusion, matching updateTaskAssignees
  // (createComment excludes the author; assignment notifications don't).
  for (const recipientId of input.assignees ?? []) {
    await enqueueNotification("task_assigned", {
      recipientId,
      taskId: task._id.toString(),
      assignedBy: requestingUserId,
    });
  }

  return task;
}

export async function getTaskById(task: HydratedDocument<TTask>) {
  // already fetched + team-membership-verified by requireTaskAccess
  return task;
}

// edit gate — team-admin OR an assignee of this task OR the parent
// project's owner. Deliberately an OR, same shape as project.service.ts's
// assertCanManageProject. Status changes stay open to any team member
// (requireTaskAccess already covers that). Called from updateTask and
// deleteAttachment.
function assertCanManageTask(
  task: HydratedDocument<TTask>,
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  const membership = team.members.find(
    (m) => m.user.toString() === requestingUserId,
  );
  const isTeamAdmin = membership?.role === "admin";
  const isAssignee = task.assignees.some(
    (a) => a.toString() === requestingUserId,
  );
  const isProjectOwner = project.owner.toString() === requestingUserId;

  if (!isTeamAdmin && !isAssignee && !isProjectOwner) {
    throw new AppError(
      "Only a team admin, an assignee, or the project owner can modify this task",
      403,
    );
  }
}

// administer gate — team-admin OR the parent project's owner. Deliberately
// omits assertCanManageTask's isAssignee branch: assignment is now an
// admin-only action (see updateTaskAssignees/createTask below), so letting
// an assignee reassign or delete would reopen a self-assign-then-escalate
// path (a plain member assigns themselves via updateTaskAssignees, which
// then satisfies assertCanManageTask's isAssignee branch and grants edit/
// delete). Called from createTask (only when assignees are supplied),
// updateTaskAssignees, and deleteTask.
function assertCanAdministerTask(
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  const membership = team.members.find(
    (m) => m.user.toString() === requestingUserId,
  );
  const isTeamAdmin = membership?.role === "admin";
  const isProjectOwner = project.owner.toString() === requestingUserId;

  if (!isTeamAdmin && !isProjectOwner) {
    throw new AppError(
      "Only a team admin or the project owner can assign or delete this task",
      403,
    );
  }
}

export async function updateTask(
  task: HydratedDocument<TTask>,
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
  updates: {
    title?: string;
    description?: string;
    priority?: number;
    dueDate?: Date;
  },
) {
  assertCanManageTask(task, project, team, requestingUserId);

  // snapshot before mutating — same diff-before-mutate technique
  // updateTaskAssignees already uses — only log when priority genuinely
  // changes, not on every title/description/dueDate edit.
  const previousPriority = task.priority;

  if (updates.title !== undefined) task.title = updates.title;
  if (updates.description !== undefined) task.description = updates.description;
  if (updates.priority !== undefined) task.priority = updates.priority;
  if (updates.dueDate !== undefined) task.dueDate = updates.dueDate;

  await task.save();

  if (updates.priority !== undefined && updates.priority !== previousPriority) {
    const actor = await User.findById(requestingUserId).select("name");
    await ActivityLog.create({
      entityType: "Task",
      entityId: task._id,
      action: "task.priority_changed",
      actor: requestingUserId,
      actorName: actor?.name ?? "Unknown User",
      metadata: { from: previousPriority, to: updates.priority },
    });
  }

  return task;
}

export async function updateTaskStatus(
  task: HydratedDocument<TTask>,
  status: TTask["status"],
  requestingUserId: string,
) {
  const previousStatus = task.status;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const actor = await User.findById(requestingUserId)
        .select("name")
        .session(session);

      task.status = status;
      await task.save({ session });

      await ActivityLog.create(
        [
          {
            entityType: "Task",
            entityId: task._id,
            action: "task.status_changed",
            actor: requestingUserId,
            actorName: actor?.name ?? "Unknown User",
            metadata: { from: previousStatus, to: status },
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  return task;
}

export async function updateTaskAssignees(
  task: HydratedDocument<TTask>,
  project: HydratedDocument<TProject>,
  assignees: string[],
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  // team-admin OR project-owner only — was previously open to any team
  // member, which let a plain member self-assign and, via
  // assertCanManageTask's isAssignee branch, escalate to edit/delete.
  assertCanAdministerTask(project, team, requestingUserId);
  assertAssigneesAreTeamMembers(assignees, team);

  // snapshot before the transaction mutates task.assignees in place — needed
  // below to diff old vs. new and only notify genuinely NEW assignees
  const previousAssignees = task.assignees.map((a) => a.toString());

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const actor = await User.findById(requestingUserId)
        .select("name")
        .session(session);

      task.assignees = assignees.map((id) => new Types.ObjectId(id));
      await task.save({ session });

      await ActivityLog.create(
        [
          {
            entityType: "Task",
            entityId: task._id,
            action: "task.assignees_changed",
            actor: requestingUserId,
            actorName: actor?.name ?? "Unknown User",
            metadata: { assignees },
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  // enqueued after the transaction commits — BullMQ isn't transactional with
  // Mongo, so this can't be part of the atomic unit. Only genuinely new
  // assignees get notified, not people who were already assigned.
  const newlyAssigned = assignees.filter(
    (id) => !previousAssignees.includes(id),
  );
  for (const recipientId of newlyAssigned) {
    await enqueueNotification("task_assigned", {
      recipientId,
      taskId: task._id.toString(),
      assignedBy: requestingUserId,
    });
  }

  return task;
}

export async function deleteTask(
  task: HydratedDocument<TTask>,
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  // team-admin OR project-owner only — was previously assertCanManageTask
  // (which also allows an assignee), reopening the same self-assign
  // escalation updateTaskAssignees now closes.
  assertCanAdministerTask(project, team, requestingUserId);
  // tasks have no soft-delete rule (unlike Projects) — hard delete
  await task.deleteOne();
}

// any team member can upload — no assertCanManageTask gate, matches
// createTask's own precedent of not needing special permission beyond
// being a team member.
export async function addAttachment(
  task: HydratedDocument<TTask>,
  file: Express.Multer.File,
  uploaderId: string,
) {
  task.attachments.push({
    filename: file.filename,
    originalName: file.originalname,
    url: "", // set below, once the pushed subdocument has its auto-generated _id
    mimetype: file.mimetype,
    size: file.size,
    uploadedBy: new Types.ObjectId(uploaderId),
    uploadedAt: new Date(),
  });

  // Mongoose assigns the subdocument's _id synchronously on push (before
  // save) — safe to read it here to build this attachment's own download URL.
  const attachment = task.attachments[task.attachments.length - 1]!;
  attachment.url = `/api/tasks/${task._id.toString()}/attachments/${attachment._id.toString()}`;

  await task.save();

  const actor = await User.findById(uploaderId).select("name");
  await ActivityLog.create({
    entityType: "Task",
    entityId: task._id,
    action: "task.attachment_uploaded",
    actor: uploaderId,
    actorName: actor?.name ?? "Unknown User",
    metadata: { filename: attachment.originalName },
  });

  return task;
}

export function getAttachment(
  task: HydratedDocument<TTask>,
  attachmentId: string,
) {
  const attachment = task.attachments.id(attachmentId);
  if (!attachment) {
    throw new AppError("Attachment not found", 404);
  }
  return attachment;
}

export async function deleteAttachment(
  task: HydratedDocument<TTask>,
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  attachmentId: string,
  requestingUserId: string,
) {
  // reuses the same OR rule as updateTask (team-admin, assignee, or
  // project owner) — an attachment is part of the Task document itself,
  // not a personal remark like a Comment, so it gets Task's edit rule, not
  // the stricter admin-only administer rule deleteTask uses.
  assertCanManageTask(task, project, team, requestingUserId);

  const attachment = getAttachment(task, attachmentId);
  const originalName = attachment.originalName;
  const filePath = path.join(
    process.cwd(),
    "uploads",
    "tasks",
    task._id.toString(),
    attachment.filename,
  );

  attachment.deleteOne();
  await task.save();

  fs.unlink(filePath, (err) => {
    if (err && err.code !== "ENOENT") {
      logger.warn({ err, filePath }, "Failed to delete attachment file");
    }
  });

  const actor = await User.findById(requestingUserId).select("name");
  await ActivityLog.create({
    entityType: "Task",
    entityId: task._id,
    action: "task.attachment_removed",
    actor: requestingUserId,
    actorName: actor?.name ?? "Unknown User",
    metadata: { filename: originalName },
  });

  return task;
}
