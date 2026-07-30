import { Project } from "../models/project.model.js";
import { AppError } from "../utils/AppError.js";
import type { HydratedDocument } from "mongoose";
import type { TProject } from "../models/project.model.js";
import type { TTeam } from "../models/team.model.js";
import mongoose from "mongoose";
import type { ListProjectsQuery } from "@dev-collab/shared";
import { escapeRegExp } from "../utils/escapeRegExp.js";

export async function listTeamProjects(
  teamId: string,
  query: ListProjectsQuery,
) {
  const { search, page, pageSize, sortBy, sortOrder, includeArchived } = query;

  // Same aggregation-pipeline shape as team.service.ts's listMyTeams:
  // $lookup (not $group) for taskCount, since $lookup always returns an
  // array — empty if no matching tasks — so $size correctly yields 0 with
  // no omission risk. Needed because the old find()+sort() had no
  // pagination at all (returned every project every time) and couldn't
  // sort-then-paginate by a computed field like taskCount.
  const skip = (page - 1) * pageSize;
  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const sortField =
    sortBy === "title" || sortBy === "taskCount" ? sortBy : "createdAt";

  const pipeline: mongoose.PipelineStage[] = [
    {
      $match: {
        team: new mongoose.Types.ObjectId(teamId),
        ...(includeArchived ? {} : { status: "active" }),
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "owner",
        foreignField: "_id",
        as: "ownerDoc",
      },
    },
    { $unwind: "$ownerDoc" },
    {
      $lookup: {
        from: "tasks",
        localField: "_id",
        foreignField: "project",
        as: "taskDocs",
      },
    },
    {
      $addFields: {
        ownerName: "$ownerDoc.name",
        taskCount: { $size: "$taskDocs" },
      },
    },
  ];

  if (search) {
    // ownerName only exists from here on — search-by-owner-name falls out
    // of the pipeline for free, same reasoning as Teams' admin-name search.
    const pattern = { $regex: escapeRegExp(search), $options: "i" };
    pipeline.push({
      $match: { $or: [{ title: pattern }, { ownerName: pattern }] },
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
              status: 1,
              team: 1,
              owner: 1,
              ownerName: 1,
              taskCount: 1,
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
      status: "active" | "archived";
      team: mongoose.Types.ObjectId;
      owner: mongoose.Types.ObjectId;
      ownerName: string;
      taskCount: number;
      createdAt: Date;
      updatedAt: Date;
    }>;
    totalCount: Array<{ count: number }>;
  };

  const [result] = await Project.aggregate<FacetResult>(pipeline);
  const rawProjects = result?.data ?? [];
  const total = result?.totalCount[0]?.count ?? 0;

  return {
    projects: rawProjects.map((p) => ({
      _id: p._id.toString(),
      title: p.title,
      description: p.description,
      team: p.team.toString(),
      owner: p.owner.toString(),
      ownerName: p.ownerName,
      status: p.status,
      taskCount: p.taskCount,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  };
}

export async function createProject(
  teamId: string,
  ownerId: string,
  title: string,
  description?: string,
) {
  const project = await Project.create({
    title,
    description,
    team: teamId,
    owner: ownerId,
  });
  return project;
}

export async function getProjectById(project: HydratedDocument<TProject>) {
  // already fetched + team-membership-verified by requireProjectTeamRole
  return project;
}

function assertCanManageProject(
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  const isOwner = project.owner.toString() === requestingUserId;

  const membership = team.members.find(
    (m) => m.user.toString() === requestingUserId,
  );
  const isTeamAdmin = membership?.role === "admin";

  if (!isOwner && !isTeamAdmin) {
    throw new AppError(
      "Only the project owner or a team admin can perform this action",
      403,
    );
  }
}

export async function updateProject(
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
  updates: { title?: string; description?: string },
) {
  assertCanManageProject(project, team, requestingUserId);

  if (updates.title !== undefined) project.title = updates.title;
  if (updates.description !== undefined)
    project.description = updates.description;

  await project.save();
  return project;
}

export async function archiveProject(
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  assertCanManageProject(project, team, requestingUserId);

  project.status = "archived";
  await project.save();
  return project;
}
