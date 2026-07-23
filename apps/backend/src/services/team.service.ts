import { Team } from '../models/team.model.js';
import { User } from '../models/user.model.js';
import { AppError } from '../utils/AppError.js';
import type { HydratedDocument } from 'mongoose';
import type { TTeam } from '../models/team.model.js';
import { Project } from '../models/project.model.js';
import { Task } from '../models/task.model.js';
import { ActivityLog } from '../models/activityLog.model.js';
import mongoose from 'mongoose';
import { Comment } from '../models/comment.model.js';

export async function listMyTeams(userId: string) {
  return Team.find({ 'members.user': userId }).select('name owner members createdAt');
}

export async function createTeam(userId: string, name: string) {
  const team = await Team.create({
    name,
    owner: userId,
    members: [{ user: userId, role: 'admin' }],
  });
  return team;
}

export async function getTeamById(team: HydratedDocument<TTeam>) {
  // team is already fetched + membership-checked by requireTeamRole —
  // this function exists mainly so the controller has a consistent
  // service-layer call, and a natural place to add .populate() later
  // (e.g. populating members.user with name/email for a team detail view)
  return team.populate('members.user', 'name email avatarUrl');
}

export async function updateTeamName(team: HydratedDocument<TTeam>, name: string) {
  team.name = name;
  await team.save();
  return team;
}

export async function addMember(team: HydratedDocument<TTeam>, email: string) {
  const userToAdd = await User.findOne({ email });
  if (!userToAdd) {
    throw new AppError('No account exists with that email', 404);
  }

  const alreadyMember = team.members.some(
    (m) => m.user.toString() === userToAdd._id.toString()
  );
  if (alreadyMember) {
    throw new AppError('User is already a member of this team', 409);
  }

  team.members.push({ user: userToAdd._id, role: 'member' });
  await team.save();
  return team;
}

export async function removeMember(
  team: HydratedDocument<TTeam>,
  targetUserId: string,
  requestingUserId: string
) {
  if (targetUserId === requestingUserId) {
    throw new AppError(
      'You cannot remove yourself. Transfer ownership or use a different account.',
      403
    );
  }

  const targetMembership = team.members.find(
    (m) => m.user.toString() === targetUserId
  );
  if (!targetMembership) {
    throw new AppError('User is not a member of this team', 404);
  }

  if (targetMembership.role === 'admin') {
    const adminCount = team.members.filter((m) => m.role === 'admin').length;
    if (adminCount <= 1) {
      throw new AppError('Team must have at least one admin', 400);
    }
  }

  team.members.pull({ _id: targetMembership._id });
  await team.save();
  return team;
}

export async function deleteTeam(team: HydratedDocument<TTeam>, requestingUserId: string) {
  if (team.owner.toString() !== requestingUserId) {
    throw new AppError('Only the team owner can delete this team', 403);
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const projects = await Project.find({ team: team._id }).session(session);
      const projectIds = projects.map((p) => p._id);

      const tasks = await Task.find({ project: { $in: projectIds } }).session(session);
      const taskIds = tasks.map((t) => t._id);

      await Comment.deleteMany({ task: { $in: taskIds } }).session(session);
      await ActivityLog.deleteMany({
        entityType: 'Task',
        entityId: { $in: taskIds },
      }).session(session);
      await ActivityLog.deleteMany({
        entityType: 'Project',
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