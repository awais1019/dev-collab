import { User } from "../models/user.model.js";
import { Team } from "../models/team.model.js";
import type { TTeam } from "../models/team.model.js";
import { RefreshToken } from "../models/refreshToken.model.js";
import { Project } from "../models/project.model.js";
import { Task } from "../models/task.model.js";
import { AppError } from "../utils/AppError.js";
import type { HydratedDocument } from "mongoose";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

type TCursor = { createdAt: Date; id: string };

// same cursor shape/mechanics as notification.service.ts's listNotifications
// (most-recent-first) — an admin oversight feed reads most naturally
// newest-first, same reasoning as Notifications.
function encodeCursor(doc: { createdAt: Date; _id: unknown }): string {
  const payload: TCursor = {
    createdAt: doc.createdAt,
    id: (doc._id as { toString(): string }).toString(),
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

export async function listUsers(cursor?: string, limit = DEFAULT_LIMIT) {
  const effectiveLimit = Math.min(limit, MAX_LIMIT);
  const filter: Record<string, unknown> = {};

  if (cursor) {
    const decoded = decodeCursor(cursor);
    filter.$or = [
      { createdAt: { $lt: decoded.createdAt } },
      { createdAt: decoded.createdAt, _id: { $lt: decoded.id } },
    ];
  }

  // explicit .select() as defense-in-depth on top of passwordHash's existing
  // schema-level select:false — never leak the hash even accidentally.
  const rows = await User.find(filter)
    .select("name email role isActive createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .limit(effectiveLimit + 1);

  const hasMore = rows.length > effectiveLimit;
  const page = hasMore ? rows.slice(0, effectiveLimit) : rows;
  const nextCursor = hasMore ? encodeCursor(page[page.length - 1]!) : null;

  const users = page.map((u) => ({
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    role: u.role,
    isActive: u.isActive,
    createdAt: u.createdAt.toISOString(),
  }));

  return { users, nextCursor };
}

export async function updateUserStatus(
  adminUserId: string,
  targetUserId: string,
  isActive: boolean,
) {
  // an admin cannot deactivate themselves — scoped to the deactivate
  // direction only. Self-reactivate would be a practical no-op anyway
  // (you must already be active to be authenticated and reach this
  // endpoint at all), so it isn't blocked — mirrors Team's narrow
  // "can't remove yourself" framing, not a blanket self-modification block.
  if (targetUserId === adminUserId && !isActive) {
    throw new AppError("Cannot deactivate your own account", 403);
  }

  const user = await User.findById(targetUserId);
  if (!user) {
    throw new AppError("User not found", 404);
  }

  user.isActive = isActive;
  await user.save();

  if (!isActive) {
    // revoke every existing session for this user — same intentional
    // invalidation pattern as auth.service.ts's logout(), just updateMany
    // instead of a single updateOne. Defense-in-depth: authMiddleware
    // already re-checks isActive live on every request (so an existing
    // access token already stops working on the very next call, not after
    // the 15-minute expiry), and refresh() already re-checks isActive too
    // — but explicit revocation doesn't rely on that as an incidental
    // side-effect, and it's what proves deactivation is truly intentional.
    await RefreshToken.updateMany({ user: targetUserId }, { revoked: true });
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function listTeams(cursor?: string, limit = DEFAULT_LIMIT) {
  const effectiveLimit = Math.min(limit, MAX_LIMIT);
  const filter: Record<string, unknown> = {};

  if (cursor) {
    const decoded = decodeCursor(cursor);
    filter.$or = [
      { createdAt: { $lt: decoded.createdAt } },
      { createdAt: decoded.createdAt, _id: { $lt: decoded.id } },
    ];
  }

  // single query, not N+1 — .populate() resolves `owner` via one $in lookup
  // under the hood, regardless of page size.
  type TTeamWithPopulatedOwner = Omit<TTeam, "owner"> & {
    owner: { _id: { toString(): string }; name: string };
  };

  const rows = (await Team.find(filter)
    .select("name owner members createdAt")
    .populate("owner", "name")
    .sort({ createdAt: -1, _id: -1 })
    .limit(
      effectiveLimit + 1,
    )) as unknown as HydratedDocument<TTeamWithPopulatedOwner>[];

  const hasMore = rows.length > effectiveLimit;
  const page = hasMore ? rows.slice(0, effectiveLimit) : rows;
  const nextCursor = hasMore ? encodeCursor(page[page.length - 1]!) : null;

  const teams = page.map((t) => ({
    _id: t._id.toString(),
    name: t.name,
    ownerId: t.owner._id.toString(),
    ownerName: t.owner.name,
    memberCount: t.members.length,
    createdAt: t.createdAt.toISOString(),
  }));

  return { teams, nextCursor };
}

export async function getStats() {
  // plain counts, no aggregation — a one-line platform-health glance, NOT
  // the team-scoped Analytics Dashboard (analytics.service.ts). Different
  // concept, deliberately not reused here.
  const [totalUsers, totalTeams, totalProjects, totalTasks] = await Promise.all(
    [
      User.countDocuments(),
      Team.countDocuments(),
      Project.countDocuments(),
      Task.countDocuments(),
    ],
  );

  return { totalUsers, totalTeams, totalProjects, totalTasks };
}
