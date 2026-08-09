import { Team } from "../models/team.model.js";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/AppError.js";
import type { HydratedDocument } from "mongoose";
import type { TTeam } from "../models/team.model.js";
import { Project } from "../models/project.model.js";
import { Task } from "../models/task.model.js";
import { ActivityLog } from "../models/activityLog.model.js";
import mongoose from "mongoose";
import { Comment } from "../models/comment.model.js";
import type { ListTeamsQuery } from "@dev-collab/shared";
import { escapeRegExp } from "../utils/escapeRegExp.js";

export async function listMyTeams(userId: string, query: ListTeamsQuery) {
  const { search, page, pageSize, sortBy, sortOrder } = query;

  // Single aggregation pipeline, replacing the old find()+separate-
  // Project.aggregate()+JS-merge implementation. That older approach could
  // only compute projectCount for the *current page's* rows (post-
  // pagination), which made it impossible to sort-then-paginate by a
  // computed/cross-collection field like projectCount or memberCount — the
  // count has to exist before $skip/$limit run. $lookup (not $group) is
  // used deliberately: unlike analytics.service.ts's projectBreakdown
  // (where a child-side $group alone would silently omit zero-count
  // parents), $lookup always returns an array — empty if no matches — so
  // $size correctly yields 0 with no omission risk.
  const skip = (page - 1) * pageSize;
  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const sortField =
    sortBy === "projectCount" || sortBy === "memberCount" || sortBy === "name"
      ? sortBy
      : "createdAt";

  const pipeline: mongoose.PipelineStage[] = [
    { $match: { "members.user": new mongoose.Types.ObjectId(userId) } },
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
        from: "projects",
        localField: "_id",
        foreignField: "team",
        as: "projectDocs",
      },
    },
    {
      $addFields: {
        ownerName: "$ownerDoc.name",
        memberCount: { $size: "$members" },
        projectCount: { $size: "$projectDocs" },
      },
    },
  ];

  if (search) {
    // ownerName only exists from here on, which is exactly what lets
    // "search by admin name" fall out of this pipeline for free.
    const pattern = { $regex: escapeRegExp(search), $options: "i" };
    pipeline.push({
      $match: { $or: [{ name: pattern }, { ownerName: pattern }] },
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
              name: 1,
              owner: 1,
              ownerName: 1,
              memberCount: 1,
              projectCount: 1,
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
      name: string;
      owner: mongoose.Types.ObjectId;
      ownerName: string;
      memberCount: number;
      projectCount: number;
      createdAt: Date;
      updatedAt: Date;
    }>;
    totalCount: Array<{ count: number }>;
  };

  const [result] = await Team.aggregate<FacetResult>(pipeline);
  const rawTeams = result?.data ?? [];
  const total = result?.totalCount[0]?.count ?? 0;

  return {
    teams: rawTeams.map((t) => ({
      _id: t._id.toString(),
      name: t.name,
      owner: t.owner.toString(),
      ownerName: t.ownerName,
      memberCount: t.memberCount,
      projectCount: t.projectCount,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  };
}

export async function createTeam(userId: string, name: string) {
  const team = await Team.create({
    name,
    owner: userId,
    members: [{ user: userId, role: "admin" }],
  });
  return team;
}

export async function getTeamById(team: HydratedDocument<TTeam>) {
  // team is already fetched + membership-checked by requireTeamRole —
  // this function exists mainly so the controller has a consistent
  // service-layer call, and a natural place to add .populate() later
  // (e.g. populating members.user with name/email for a team detail view)
  return team.populate("members.user", "name email avatarUrl");
}

export async function updateTeamName(
  team: HydratedDocument<TTeam>,
  name: string,
) {
  team.name = name;
  await team.save();
  return team;
}

// candidates for the add-member picker: platform users not already on
// this team, excluding deactivated accounts (a can't-log-in account is a
// pointless add — this is a new decision, not copied from admin.service.ts's
// listUsers, which deliberately includes inactive users for a different
// reason: reactivating them) and excluding unverified accounts (addMember
// rejects them too — filtering here just keeps them out of the picker in
// the first place). Small, non-paginated result set (capped at
// 20) — same "small bounded list" reasoning listMyTeams already used for
// Teams itself, not cursor machinery.
export async function listEligibleMembers(
  team: HydratedDocument<TTeam>,
  search?: string,
) {
  const existingMemberIds = team.members.map((m) => m.user);

  const filter: Record<string, unknown> = {
    _id: { $nin: existingMemberIds },
    isActive: true,
    isEmailVerified: true,
  };
  if (search) {
    const pattern = { $regex: escapeRegExp(search), $options: "i" };
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const users = await User.find(filter)
    .select("name email avatarUrl")
    .limit(20);

  return users.map((u) => ({
    _id: u._id.toString(),
    name: u.name,
    email: u.email,
    avatarUrl: u.avatarUrl,
  }));
}

export async function addMember(
  team: HydratedDocument<TTeam>,
  userId: string,
  role: "admin" | "member",
  requestingUserId: string,
) {
  // minting another team admin is owner-only — same reasoning/comment
  // style as updateMemberRole below: requireTeamRole('admin') at the
  // route only proves the caller is *an* admin, not the owner, so any
  // admin submitting role:"admin" here would otherwise be able to
  // promote an arbitrary user without ever going through
  // updateMemberRole's owner-only gate.
  if (role === "admin" && team.owner.toString() !== requestingUserId) {
    throw new AppError("Only the team owner can add a member as admin", 403);
  }

  const userToAdd = await User.findById(userId);
  if (!userToAdd) {
    throw new AppError("User not found", 404);
  }

  // team membership implies real collaboration access (viewing/creating
  // tasks, comments, etc.) — an unverified email means the account isn't
  // confirmed to belong to whoever registered it, so it shouldn't be
  // addable even by direct API call with a raw user id.
  if (!userToAdd.isEmailVerified) {
    throw new AppError(
      "User must verify their email address before being added to a team",
      400,
    );
  }

  const alreadyMember = team.members.some(
    (m) => m.user.toString() === userToAdd._id.toString(),
  );
  if (alreadyMember) {
    throw new AppError("User is already a member of this team", 409);
  }

  team.members.push({ user: userToAdd._id, role });
  await team.save();
  // without this, every member (not just the one just added) comes back
  // as a bare id string instead of {_id,name,email,avatarUrl} — req.team
  // (the source of `team` here) is fetched unpopulated by requireTeamRole,
  // and the frontend replaces its whole currentTeam with this response,
  // so an unpopulated return here corrupts every already-rendered member,
  // not just the new one. Same populate getTeamById already uses.
  return team.populate("members.user", "name email avatarUrl");
}

export async function removeMember(
  team: HydratedDocument<TTeam>,
  targetUserId: string,
  requestingUserId: string,
) {
  if (targetUserId === requestingUserId) {
    throw new AppError(
      "You cannot remove yourself. Transfer ownership or use a different account.",
      403,
    );
  }

  const targetMembership = team.members.find(
    (m) => m.user.toString() === targetUserId,
  );
  if (!targetMembership) {
    throw new AppError("User is not a member of this team", 404);
  }

  // the owner must stay a member — otherwise team.owner points at a
  // non-member who can never again pass requireTeamRole, permanently
  // orphaning the owner-only endpoints (updateMemberRole, deleteTeam).
  // Previously only self-removal was blocked, so a second admin could
  // evict the owner whenever adminCount > 1.
  if (targetUserId === team.owner.toString()) {
    throw new AppError("The team owner cannot be removed from the team", 403);
  }

  if (targetMembership.role === "admin") {
    const adminCount = team.members.filter((m) => m.role === "admin").length;
    if (adminCount <= 1) {
      throw new AppError("Team must have at least one admin", 400);
    }
  }

  team.members.pull({ _id: targetMembership._id });
  await team.save();
  return team.populate("members.user", "name email avatarUrl");
}

export async function updateMemberRole(
  team: HydratedDocument<TTeam>,
  targetUserId: string,
  requestingUserId: string,
  newRole: "admin" | "member",
) {
  // owner-only — requireTeamRole has no concept of "owner" (only
  // admin/member), so — same as deleteTeam below — the route stays gated
  // at requireTeamRole('admin') and the real owner-only enforcement lives
  // here, the established pattern in this codebase for expressing "owner".
  if (team.owner.toString() !== requestingUserId) {
    throw new AppError("Only the team owner can change member roles", 403);
  }

  // without this, the owner could demote themselves to 'member' while
  // remaining team.owner, then be permanently locked out of this
  // owner-only, admin-gated endpoint (unable to ever re-promote
  // themselves). This guard is also why no last-admin count-check is
  // needed below: it makes the owner a permanent admin, which alone
  // guarantees admin count never reaches 0 through this endpoint,
  // regardless of what happens to any other member — copying
  // removeMember's count-check here would just be unreachable dead code.
  if (targetUserId === requestingUserId) {
    throw new AppError(
      "Cannot change your own role. Transfer ownership first if you want to step back.",
      403,
    );
  }

  const targetMembership = team.members.find(
    (m) => m.user.toString() === targetUserId,
  );
  if (!targetMembership) {
    throw new AppError("User is not a member of this team", 404);
  }

  targetMembership.role = newRole;
  await team.save();
  return team.populate("members.user", "name email avatarUrl");
}

export async function deleteTeam(
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
) {
  if (team.owner.toString() !== requestingUserId) {
    throw new AppError("Only the team owner can delete this team", 403);
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const projects = await Project.find({ team: team._id }).session(session);
      const projectIds = projects.map((p) => p._id);

      const tasks = await Task.find({ project: { $in: projectIds } }).session(
        session,
      );
      const taskIds = tasks.map((t) => t._id);

      await Comment.deleteMany({ task: { $in: taskIds } }).session(session);
      await ActivityLog.deleteMany({
        entityType: "Task",
        entityId: { $in: taskIds },
      }).session(session);
      await ActivityLog.deleteMany({
        entityType: "Project",
        entityId: { $in: projectIds },
      }).session(session);
      await Task.deleteMany({ project: { $in: projectIds } }).session(session);
      await Project.deleteMany({ team: team._id }).session(session);
      await team.deleteOne().session(session);
    });
  } finally {
    await session.endSession();
  }
}
