import request from "supertest";
import bcrypt from "bcrypt";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { User } from "../src/models/user.model.js";
import { signAccessToken } from "../src/utils/jwt.js";
import { BCRYPT_COST } from "../src/utils/constants.js";

beforeAll(async () => {
  await connectTestDB();
}, 60000);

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

async function createTask(token: string, projectId: string, title: string) {
  const res = await request(app)
    .post(`/api/projects/${projectId}/tasks`)
    .set("Authorization", `Bearer ${token}`)
    .send({ title });
  return res.body.task;
}

// no promotion endpoint exists by design — the only way to get an admin in
// this system is a direct DB write (in production: MongoDB Compass; in
// tests: User.create), never through register().
async function seedAdmin(email: string) {
  const passwordHash = await bcrypt.hash("password123", BCRYPT_COST);
  const user = await User.create({
    name: "Admin User",
    email,
    passwordHash,
    role: "admin",
    isEmailVerified: true,
  });

  // log in for real rather than hand-signing a JWT — proves the whole
  // path end-to-end, including that requireRole reads role off a
  // genuinely-issued token.
  const loginRes = await request(app)
    .post("/api/auth/login")
    .send({ email, password: "password123" });

  return { userId: user._id.toString(), token: loginRes.body.accessToken };
}

describe("Admin panel", () => {
  it("blocks a non-admin with 403 on every admin endpoint", async () => {
    const { token, userId } = await registerUser("user1@example.com");

    const usersRes = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${token}`);
    expect(usersRes.status).toBe(403);

    const statusRes = await request(app)
      .patch(`/api/admin/users/${userId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .send({ isActive: false });
    expect(statusRes.status).toBe(403);

    const teamsRes = await request(app)
      .get("/api/admin/teams")
      .set("Authorization", `Bearer ${token}`);
    expect(teamsRes.status).toBe(403);

    const statsRes = await request(app)
      .get("/api/admin/stats")
      .set("Authorization", `Bearer ${token}`);
    expect(statsRes.status).toBe(403);
  });

  it("rejects an invalid status body with 400", async () => {
    const { token, userId } = await seedAdmin("admin1@example.com");

    const res = await request(app)
      .patch(`/api/admin/users/${userId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .send({}); // missing isActive
    expect(res.status).toBe(400);
  });

  it("admin can list users and teams, paginated with no duplicates or gaps", async () => {
    const { token } = await seedAdmin("admin2@example.com");
    for (let i = 1; i <= 5; i++) {
      await registerUser(`bulk${i}@example.com`);
    }
    // 5 registered users + 1 admin = 6 total

    const seenEmails: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const res = await request(app)
        .get("/api/admin/users")
        .query({ limit: 2, ...(cursor ? { cursor } : {}) })
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      seenEmails.push(...res.body.users.map((u: any) => u.email));
      cursor = res.body.nextCursor ?? undefined;
      pages++;
      expect(pages).toBeLessThanOrEqual(10); // guard against an infinite loop on a bug
    } while (cursor);

    expect(pages).toBe(3); // 2 + 2 + 2
    expect(new Set(seenEmails).size).toBe(6); // no duplicates
    expect(seenEmails).toHaveLength(6); // no gaps

    const teamOwner = await registerUser("teamowner@example.com");
    await createTeam(teamOwner.token, "Team A");
    const teamsRes = await request(app)
      .get("/api/admin/teams")
      .set("Authorization", `Bearer ${token}`);
    expect(teamsRes.status).toBe(200);
    expect(teamsRes.body.teams).toHaveLength(1);
    expect(teamsRes.body.teams[0]).toMatchObject({
      name: "Team A",
      ownerName: "Test User",
      memberCount: 1,
    });
  });

  it("deactivating a user revokes their existing refresh session", async () => {
    const { token: adminToken } = await seedAdmin("admin3@example.com");

    await request(app).post("/api/auth/register").send({
      name: "Target User",
      email: "target3@example.com",
      password: "password123",
    });
    await User.updateOne(
      { email: "target3@example.com" },
      { isEmailVerified: true },
    );
    const targetLoginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "target3@example.com", password: "password123" });
    const targetId = targetLoginRes.body.user.id;
    const targetCookie = targetLoginRes.headers["set-cookie"];

    // the session works before deactivation
    const refreshBefore = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", targetCookie);
    expect(refreshBefore.status).toBe(200);

    const deactivateRes = await request(app)
      .patch(`/api/admin/users/${targetId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.user.isActive).toBe(false);

    // the ORIGINAL cookie (issued before deactivation) must now be dead —
    // note refresh() rotates on every call, so refreshBefore already
    // rotated the token once; re-using the original cookie here proves
    // updateMany({user}, {revoked:true}) caught every token for this user,
    // not just the most recent one.
    const refreshAfter = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", targetCookie);
    expect(refreshAfter.status).toBe(401);
  });

  it("blocks an admin from deactivating themselves", async () => {
    const { token, userId } = await seedAdmin("admin4@example.com");

    const res = await request(app)
      .patch(`/api/admin/users/${userId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .send({ isActive: false });
    expect(res.status).toBe(403);

    const stillActive = await User.findById(userId);
    expect(stillActive!.isActive).toBe(true);
  });

  it("returns correct platform-wide stats for known seeded data", async () => {
    const { token: adminToken } = await seedAdmin("admin5@example.com");
    const owner = await registerUser("owner5@example.com");
    await registerUser("other5@example.com");
    // 3 users total: admin + owner + other

    const team1 = await createTeam(owner.token, "Team 1");
    const team2 = await createTeam(owner.token, "Team 2");
    // 2 teams

    const p1 = await createProject(owner.token, team1._id, "Project 1");
    const p2 = await createProject(owner.token, team1._id, "Project 2");
    const p3 = await createProject(owner.token, team2._id, "Project 3");
    // 3 projects

    await createTask(owner.token, p1._id, "Task 1");
    await createTask(owner.token, p1._id, "Task 2");
    await createTask(owner.token, p2._id, "Task 3");
    await createTask(owner.token, p3._id, "Task 4");
    // 4 tasks

    const res = await request(app)
      .get("/api/admin/stats")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      totalUsers: 3,
      totalTeams: 2,
      totalProjects: 3,
      totalTasks: 4,
    });
  });
});
