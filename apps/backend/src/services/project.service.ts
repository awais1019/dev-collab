import { Project } from '../models/project.model.js';
import { AppError } from '../utils/AppError.js';
import type { HydratedDocument } from 'mongoose';
import type { TProject } from '../models/project.model.js';
import type { TTeam } from '../models/team.model.js';

export async function listTeamProjects(teamId: string, includeArchived: boolean) {
  const filter: Record<string, unknown> = { team: teamId };
  if (!includeArchived) {
    filter.status = 'active';
  }
  return Project.find(filter).sort({ createdAt: -1 });
}

export async function createProject(
  teamId: string,
  ownerId: string,
  title: string,
  description?: string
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
  requestingUserId: string
) {
  const isOwner = project.owner.toString() === requestingUserId;

  const membership = team.members.find((m) => m.user.toString() === requestingUserId);
  const isTeamAdmin = membership?.role === 'admin';

  if (!isOwner && !isTeamAdmin) {
    throw new AppError(
      'Only the project owner or a team admin can perform this action',
      403
    );
  }
}

export async function updateProject(
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string,
  updates: { title?: string; description?: string }
) {
  assertCanManageProject(project, team, requestingUserId);

  if (updates.title !== undefined) project.title = updates.title;
  if (updates.description !== undefined) project.description = updates.description;

  await project.save();
  return project;
}

export async function archiveProject(
  project: HydratedDocument<TProject>,
  team: HydratedDocument<TTeam>,
  requestingUserId: string
) {
  assertCanManageProject(project, team, requestingUserId);

  project.status = 'archived';
  await project.save();
  return project;
}