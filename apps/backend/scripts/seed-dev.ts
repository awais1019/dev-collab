import "dotenv/config";
import mongoose from "mongoose";
import type { HydratedDocument } from "mongoose";
import bcrypt from "bcrypt";
import { faker } from "@faker-js/faker";
import { connectDB } from "../src/config/db.js";
import { User } from "../src/models/user.model.js";
import { Team } from "../src/models/team.model.js";
import type { TTeam } from "../src/models/team.model.js";
import { Project } from "../src/models/project.model.js";
import type { TProject } from "../src/models/project.model.js";
import { Task } from "../src/models/task.model.js";
import type { TTask } from "../src/models/task.model.js";
import { Comment } from "../src/models/comment.model.js";
import { ActivityLog } from "../src/models/activityLog.model.js";
import { BCRYPT_COST } from "../src/utils/constants.js";

// Every seeded user's email ends in this domain — the single source of
// truth for "what did this script create". additive only: never touches
// anything outside data reachable from these users, so a real account
// (including a working Google-linked login) is safe by construction, not
// just by convention.
const SEED_EMAIL_DOMAIN = "@seed.local";
const SEED_PASSWORD = "password123";

const USER_COUNT = 25;
const TEAM_COUNT = 10;
const PROJECT_COUNT = 15;
const TASK_COUNT = 30;
const COMMENT_COUNT = 40;

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickN<T>(arr: T[], n: number): T[] {
  const shuffled = [...arr].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.min(n, arr.length));
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Deletes only documents reachable from @seed.local users, walking the
// same dependency order as team.service.ts's deleteTeam cascade
// (Comments/ActivityLog -> Tasks -> Projects -> Teams -> Users). Makes
// the script safely re-runnable without ever touching real user data.
async function cleanupPreviousSeed() {
  const seededUsers = await User.find({
    email: { $regex: `${SEED_EMAIL_DOMAIN}$` },
  }).select("_id");
  const seededUserIds = seededUsers.map((u) => u._id);
  if (seededUserIds.length === 0) {
    console.log("No previous seed data found.");
    return;
  }

  const seededTeams = await Team.find({
    owner: { $in: seededUserIds },
  }).select("_id");
  const teamIds = seededTeams.map((t) => t._id);

  const seededProjects = await Project.find({
    team: { $in: teamIds },
  }).select("_id");
  const projectIds = seededProjects.map((p) => p._id);

  const seededTasks = await Task.find({
    project: { $in: projectIds },
  }).select("_id");
  const taskIds = seededTasks.map((t) => t._id);

  const seededComments = await Comment.find({
    task: { $in: taskIds },
  }).select("_id");
  const commentIds = seededComments.map((c) => c._id);

  await ActivityLog.deleteMany({
    $or: [
      { entityType: "Task", entityId: { $in: taskIds } },
      { entityType: "Comment", entityId: { $in: commentIds } },
    ],
  });
  await Comment.deleteMany({ _id: { $in: commentIds } });
  await Task.deleteMany({ _id: { $in: taskIds } });
  await Project.deleteMany({ _id: { $in: projectIds } });
  await Team.deleteMany({ _id: { $in: teamIds } });
  await User.deleteMany({ _id: { $in: seededUserIds } });

  console.log(
    `Cleaned up previous seed: ${seededUserIds.length} users, ${teamIds.length} teams, ${projectIds.length} projects, ${taskIds.length} tasks, ${commentIds.length} comments.`,
  );
}

async function seed() {
  await connectDB();
  await cleanupPreviousSeed();

  console.log("Generating users...");
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, BCRYPT_COST);

  const regularUsersData = Array.from({ length: USER_COUNT }, (_, i) => {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    return {
      name: `${firstName} ${lastName}`,
      // index suffix guarantees uniqueness regardless of name collisions
      email: `${firstName}.${lastName}.${i}${SEED_EMAIL_DOMAIN}`.toLowerCase(),
      passwordHash,
      role: "user" as const,
      isActive: true,
      isEmailVerified: true,
    };
  });

  const adminEmail = `demo.admin${SEED_EMAIL_DOMAIN}`;
  const adminUserData = {
    name: "Demo Admin",
    email: adminEmail,
    passwordHash,
    role: "admin" as const,
    isActive: true,
    isEmailVerified: true,
  };

  const users = await User.insertMany([...regularUsersData, adminUserData]);
  // the admin doesn't need to be a team member — team membership is drawn
  // only from the regular pool
  const memberPool = users.filter((u) => u.role === "user");
  console.log(
    `Created ${users.length} users (${memberPool.length} regular + 1 admin).`,
  );

  console.log("Generating teams...");
  const teams: HydratedDocument<TTeam>[] = [];
  for (let i = 0; i < TEAM_COUNT; i++) {
    const owner = pick(memberPool);
    const otherMembers = pickN(
      memberPool.filter((u) => !u._id.equals(owner._id)),
      randomInt(2, 5),
    );
    const members = [
      { user: owner._id, role: "admin" as const },
      ...otherMembers.map((u) => ({
        user: u._id,
        role: (Math.random() < 0.25 ? "admin" : "member") as "admin" | "member",
      })),
    ];
    const team = await Team.create({
      name: `${faker.company.name()} ${faker.helpers.arrayElement(["Team", "Squad", "Crew", "Group"])}`,
      owner: owner._id,
      members,
    });
    teams.push(team);
  }
  console.log(`Created ${teams.length} teams.`);

  console.log("Generating projects...");
  // guaranteed-then-random: every team gets exactly one project first, so
  // no team ends up empty
  const projectTeamAssignments = [...teams];
  for (let i = 0; i < PROJECT_COUNT - teams.length; i++) {
    projectTeamAssignments.push(pick(teams));
  }

  const projects: {
    project: HydratedDocument<TProject>;
    team: HydratedDocument<TTeam>;
  }[] = [];
  for (const team of projectTeamAssignments) {
    const project = await Project.create({
      title: faker.company.catchPhrase(),
      description: faker.lorem.sentences({ min: 1, max: 3 }),
      team: team._id,
      owner: team.owner,
      status: Math.random() < 0.15 ? "archived" : "active",
    });
    projects.push({ project, team });
  }
  console.log(`Created ${projects.length} projects.`);

  console.log("Generating tasks + ActivityLog backfill...");
  const projectAssignmentsForTasks = [...projects];
  for (let i = 0; i < TASK_COUNT - projects.length; i++) {
    projectAssignmentsForTasks.push(pick(projects));
  }

  const statuses = ["todo", "in-progress", "done"] as const;
  const tasksWithTeam: {
    task: HydratedDocument<TTask>;
    team: HydratedDocument<TTeam>;
  }[] = [];
  const activityLogDocs: Array<Record<string, unknown>> = [];

  for (const { project, team } of projectAssignmentsForTasks) {
    const teamMemberIds = team.members.map((m) => m.user);
    const teamMemberUsers = memberPool.filter((u) =>
      teamMemberIds.some((id) => id.equals(u._id)),
    );
    const assignees = pickN(
      teamMemberUsers,
      randomInt(0, Math.min(3, teamMemberUsers.length)),
    );
    const status = pick([...statuses]);
    const creator = pick(teamMemberUsers);

    const task = await Task.create({
      title: faker.hacker.phrase().slice(0, 150),
      description: faker.lorem.sentences({ min: 1, max: 4 }),
      project: project._id,
      assignees: assignees.map((a) => a._id),
      status,
      priority: randomInt(1, 5),
      dueDate: Math.random() < 0.6 ? faker.date.soon({ days: 30 }) : undefined,
    });
    tasksWithTeam.push({ task, team });

    activityLogDocs.push({
      entityType: "Task",
      entityId: task._id,
      action: "task.created",
      actor: creator._id,
      actorName: creator.name,
      metadata: {},
    });

    if (status !== "todo" && Math.random() < 0.7) {
      const actor = pick(teamMemberUsers);
      activityLogDocs.push({
        entityType: "Task",
        entityId: task._id,
        action: "task.status_changed",
        actor: actor._id,
        actorName: actor.name,
        metadata: { from: "todo", to: status },
      });
    }
    if (assignees.length > 0 && Math.random() < 0.5) {
      activityLogDocs.push({
        entityType: "Task",
        entityId: task._id,
        action: "task.assignees_changed",
        actor: creator._id,
        actorName: creator.name,
        metadata: { assignees: assignees.map((a) => a._id.toString()) },
      });
    }
  }
  console.log(`Created ${tasksWithTeam.length} tasks.`);

  console.log("Generating comments...");
  const taskAssignmentsForComments = [...tasksWithTeam];
  for (let i = 0; i < COMMENT_COUNT - tasksWithTeam.length; i++) {
    taskAssignmentsForComments.push(pick(tasksWithTeam));
  }

  let commentCount = 0;
  for (const { task, team } of taskAssignmentsForComments) {
    const teamMemberIds = team.members.map((m) => m.user);
    const teamMemberUsers = memberPool.filter((u) =>
      teamMemberIds.some((id) => id.equals(u._id)),
    );
    const author = pick(teamMemberUsers);

    const comment = await Comment.create({
      task: task._id,
      author: author._id,
      body: faker.lorem.sentences({ min: 1, max: 3 }),
    });
    commentCount++;

    activityLogDocs.push({
      entityType: "Comment",
      entityId: comment._id,
      action: "comment_added",
      actor: author._id,
      actorName: author.name,
      // string, not entityId — matches how listTaskActivity's $or query
      // actually looks these rows up (metadata.task, unindexed but small)
      metadata: { task: task._id.toString() },
    });
  }
  console.log(`Created ${commentCount} comments.`);

  await ActivityLog.insertMany(activityLogDocs);
  console.log(`Created ${activityLogDocs.length} ActivityLog rows.`);

  console.log("\n=== Seed complete ===");
  console.log(
    `Users: ${users.length} (${memberPool.length} regular + 1 admin)`,
  );
  console.log(
    `Teams: ${teams.length}, Projects: ${projects.length}, Tasks: ${tasksWithTeam.length}, Comments: ${commentCount}`,
  );
  console.log(`\nLog in as any seeded user with password: "${SEED_PASSWORD}"`);
  console.log("Sample logins:");
  pickN(memberPool, 3).forEach((u) => console.log(`  ${u.email}`));
  console.log(`Admin login: ${adminEmail}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
