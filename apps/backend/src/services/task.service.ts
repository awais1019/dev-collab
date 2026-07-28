import mongoose, { Types } from "mongoose";
import type { HydratedDocument } from "mongoose";
import { Task } from "../models/task.model.js";
import type { TTask } from "../models/task.model.js";
import type { TTeam } from "../models/team.model.js";
import { ActivityLog } from "../models/activityLog.model.js";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/AppError.js";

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

export async function updateTask(
  task: HydratedDocument<TTask>,
  updates: {
    title?: string;
    description?: string;
    priority?: number;
    dueDate?: Date;
  },
) {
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

  return task;
}

export async function deleteTask(task: HydratedDocument<TTask>) {
  // tasks have no soft-delete rule (unlike Projects) — hard delete
  await task.deleteOne();
}
