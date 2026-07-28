import mongoose, { Types } from "mongoose";
import type { HydratedDocument } from "mongoose";
import { Task } from "../models/task.model.js";
import type { TTask } from "../models/task.model.js";
import type { TTeam } from "../models/team.model.js";
import type { TProject } from "../models/project.model.js";
import { ActivityLog } from "../models/activityLog.model.js";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/AppError.js";
import { enqueueNotification } from "../jobs/queues/notification.queue.js";

export async function listProjectTasks(projectId: string, status?: string) {
  const filter: Record<string, unknown> = { project: projectId };
  if (status) {
    filter.status = status;
  }
  // uses the {project:1, status:1} compound index on Task
  return Task.find(filter).sort({ createdAt: -1 });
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
  team: HydratedDocument<TTeam>,
  input: {
    title: string;
    description?: string;
    assignees?: string[];
    priority?: number;
    dueDate?: Date;
  },
) {
  if (input.assignees?.length) {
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
  return task;
}

export async function getTaskById(task: HydratedDocument<TTask>) {
  // already fetched + team-membership-verified by requireTaskAccess
  return task;
}

// edit/delete gate — team-admin OR an assignee of this task OR the parent
// project's owner. Deliberately an OR, same shape as project.service.ts's
// assertCanManageProject. Status changes and assignee changes stay open to
// any team member (requireTaskAccess already covers that) — this check is
// only called from updateTask/deleteTask.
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

  if (updates.title !== undefined) task.title = updates.title;
  if (updates.description !== undefined) task.description = updates.description;
  if (updates.priority !== undefined) task.priority = updates.priority;
  if (updates.dueDate !== undefined) task.dueDate = updates.dueDate;

  await task.save();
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
  assignees: string[],
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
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
  assertCanManageTask(task, project, team, requestingUserId);
  // tasks have no soft-delete rule (unlike Projects) — hard delete
  await task.deleteOne();
}
