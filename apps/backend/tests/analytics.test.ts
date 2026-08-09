import { jest } from "@jest/globals";
import request from "supertest";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { User } from "../src/models/user.model.js";
import { signAccessToken } from "../src/utils/jwt.js";
import { Task } from "../src/models/task.model.js";
import { notificationQueue } from "../src/jobs/queues/notification.queue.js";

beforeAll(async () => {
  await connectTestDB();
}, 60000);

beforeEach(() => {
  jest.spyOn(notificationQueue, "add").mockResolvedValue({} as any);
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  await disconnectTestDB();
});

afterEach(async () => {
  await clearTestDB();
});

async function registerUser(email: string) {
  await request(app)
    .post("/api/auth/register")
    .send({ name: "Test User", email, password: "password123" });
  // bypass the real email-verification flow for test setup — flip it
  // directly in the DB, then sign a token directly rather than a second
  // real login call (which would double the already-expensive
  // bcrypt-cost-12 work per test user across the whole suite)
  const user = await User.findOneAndUpdate(
    { email },
    { isEmailVerified: true },
    { new: true },
  );
  const token = signAccessToken({
    userId: user!._id.toString(),
    role: user!.role,
  });
  return { userId: user!._id.toString(), token };
}

async function createTeam(token: string, name: string) {
  const res = await request(app)
    .post("/api/teams")
    .set("Authorization", `Bearer ${token}`)
    .send({ name });
  return res.body.team;
}

async function createProject(token: string, teamId: string, title: string) {
  const res = await request(app)
    .post(`/api/teams/${teamId}/projects`)
    .set("Authorization", `Bearer ${token}`)
    .send({ title });
  return res.body.project;
}

// mirrors analytics.service.ts's private startOfWeek() exactly, so the test
// can independently compute which bucket each seeded task should land in
// rather than hardcoding "this week"/"last week" labels.
function startOfWeek(date: Date): Date {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const day = d.getUTCDay();
  const diffToMonday = day === 0 ? 6 : day - 1;
  d.setUTCDate(d.getUTCDate() - diffToMonday);
  return d;
}

describe("Team analytics", () => {
  it("returns all five metrics exactly matching a known seeded dataset, including archived projects", async () => {
    const { token: ownerToken } = await registerUser("owner1@example.com");
    const team = await createTeam(ownerToken, "Team 1");

    const p1 = await createProject(ownerToken, team._id, "Project Alpha");
    const p2 = await createProject(ownerToken, team._id, "Project Beta");
    const p3 = await createProject(ownerToken, team._id, "Project Gamma"); // stays with zero tasks

    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const tenWeeksAgo = new Date(now.getTime() - 70 * 24 * 60 * 60 * 1000);

    // { timestamps: false } is required here — Mongoose's `timestamps: true`
    // on the Task schema otherwise overwrites updatedAt with "now" on every
    // insert, which would collapse every task into the current week bucket
    // and make the weekly-completion assertions below meaningless.
    await Task.insertMany(
      [
        {
          title: "T1 overdue todo",
          project: p1._id,
          status: "todo",
          priority: 1,
          dueDate: yesterday,
          createdAt: now,
          updatedAt: now,
        },
        {
          title: "T2 not-yet-due in-progress",
          project: p1._id,
          status: "in-progress",
          priority: 3,
          dueDate: tomorrow,
          createdAt: now,
          updatedAt: now,
        },
        {
          title: "T3 done, overdue dueDate but excluded from overdueCount",
          project: p1._id,
          status: "done",
          priority: 5,
          dueDate: yesterday,
          createdAt: now,
          updatedAt: now, // this week's bucket
        },
        {
          title: "T4 done last week",
          project: p2._id,
          status: "done",
          priority: 2,
          createdAt: now,
          updatedAt: lastWeek, // previous week's bucket
        },
        {
          title: "T5 todo, no due date",
          project: p2._id,
          status: "todo",
          priority: 4,
          createdAt: now,
          updatedAt: now,
        },
        {
          title: "T6 done 10 weeks ago — outside the 8-week window",
          project: p2._id,
          status: "done",
          priority: 5,
          createdAt: now,
          updatedAt: tenWeeksAgo,
        },
        {
          title: "T7 overdue todo",
          project: p1._id,
          status: "todo",
          priority: 2,
          dueDate: yesterday,
          createdAt: now,
          updatedAt: now,
        },
      ],
      { timestamps: false },
    );

    // archive Project Beta AFTER seeding its tasks — analytics must still
    // include it, since historical data shouldn't disappear on archive.
    const archiveRes = await request(app)
      .delete(`/api/projects/${p2._id}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(archiveRes.status).toBe(200);

    const res = await request(app)
      .get(`/api/teams/${team._id}/analytics`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    const { analytics } = res.body;

    // 1. taskCountByStatus — todo: T1,T5,T7=3, in-progress: T2=1, done: T3,T4,T6=3
    expect(analytics.taskCountByStatus).toEqual({
      todo: 3,
      "in-progress": 1,
      done: 3,
    });

    // 2. taskCountByPriority — 1:T1, 2:T4+T7, 3:T2, 4:T5, 5:T3+T6
    expect(analytics.taskCountByPriority).toEqual([
      { priority: 1, count: 1 },
      { priority: 2, count: 2 },
      { priority: 3, count: 1 },
      { priority: 4, count: 1 },
      { priority: 5, count: 2 },
    ]);

    // 3. completedPerWeek — exactly 8 buckets, only T3 (this week) and T4
    // (last week) fall inside the window; T6 (10 weeks back) must NOT
    // appear, proving the date-window boundary works, not just the $group.
    expect(analytics.completedPerWeek).toHaveLength(8);
    const counts = analytics.completedPerWeek.map((w: any) => w.count);
    expect(counts).toEqual([0, 0, 0, 0, 0, 0, 1, 1]);
    expect(counts.reduce((a: number, b: number) => a + b, 0)).toBe(2); // not 3 — T6 excluded

    const thisWeekStart = startOfWeek(now);
    const expectedWeekStarts = Array.from({ length: 8 }, (_, i) => {
      const ws = new Date(thisWeekStart);
      ws.setUTCDate(ws.getUTCDate() - 7 * (7 - i));
      return ws.toISOString();
    });
    expect(analytics.completedPerWeek.map((w: any) => w.weekStart)).toEqual(
      expectedWeekStarts,
    );

    // 4. overdueCount — T1 and T7 (todo + past due). T3 is done (excluded
    // despite a past due date); T2 isn't due yet; T5/T4/T6 have no dueDate.
    expect(analytics.overdueCount).toBe(2);

    // 5. projectBreakdown — every project appears, including the archived
    // one and the zero-task one.
    expect(analytics.projectBreakdown).toHaveLength(3);
    const byTitle = Object.fromEntries(
      analytics.projectBreakdown.map((p: any) => [p.projectTitle, p]),
    );
    expect(byTitle["Project Alpha"]).toMatchObject({
      taskCount: 4,
      completedCount: 1,
    });
    expect(byTitle["Project Beta"]).toMatchObject({
      taskCount: 3,
      completedCount: 2,
    });
    expect(byTitle["Project Gamma"]).toMatchObject({
      taskCount: 0,
      completedCount: 0,
    });
  });

  it("returns an all-zero/empty payload for a team with no projects", async () => {
    const { token } = await registerUser("owner2@example.com");
    const team = await createTeam(token, "Team 2");

    const res = await request(app)
      .get(`/api/teams/${team._id}/analytics`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.analytics.taskCountByStatus).toEqual({
      todo: 0,
      "in-progress": 0,
      done: 0,
    });
    expect(res.body.analytics.taskCountByPriority).toEqual([
      { priority: 1, count: 0 },
      { priority: 2, count: 0 },
      { priority: 3, count: 0 },
      { priority: 4, count: 0 },
      { priority: 5, count: 0 },
    ]);
    expect(
      res.body.analytics.completedPerWeek.map((w: any) => w.count),
    ).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(res.body.analytics.overdueCount).toBe(0);
    expect(res.body.analytics.projectBreakdown).toEqual([]);
  });

  it("blocks a non-team-member — proves requireTeamRole reuse", async () => {
    const { token: ownerToken } = await registerUser("owner3@example.com");
    const { token: outsiderToken } = await registerUser(
      "outsider3@example.com",
    );
    const team = await createTeam(ownerToken, "Team 3");

    const res = await request(app)
      .get(`/api/teams/${team._id}/analytics`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(res.status).toBe(403);
  });
});
