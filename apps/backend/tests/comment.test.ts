import { jest } from "@jest/globals";
import request from "supertest";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { User } from "../src/models/user.model.js";
import { signAccessToken } from "../src/utils/jwt.js";
import { ActivityLog } from "../src/models/activityLog.model.js";
import { notificationQueue } from "../src/jobs/queues/notification.queue.js";

beforeAll(async () => {
  await connectTestDB();
}, 60000);

beforeEach(() => {
  // comment creation enqueues a notification job for the task's assignees —
  // mock it so these tests don't depend on a real Redis connection. Enqueue
  // argument assertions live in tests/notification.test.ts.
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

async function createTask(token: string, projectId: string, title: string) {
  const res = await request(app)
    .post(`/api/projects/${projectId}/tasks`)
    .set("Authorization", `Bearer ${token}`)
    .send({ title });
  return res.body.task;
}

describe("Comments", () => {
  it("team member can create a comment and list comments for a task", async () => {
    const { token } = await registerUser("owner1@example.com");
    const team = await createTeam(token, "Team 1");
    const project = await createProject(token, team._id, "Project A");
    const task = await createTask(token, project._id, "Task A");

    const createRes = await request(app)
      .post(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "First comment" });
    expect(createRes.status).toBe(201);
    expect(createRes.body.comment.body).toBe("First comment");

    const listRes = await request(app)
      .get(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.comments).toHaveLength(1);
    expect(listRes.body.nextCursor).toBeNull();

    const logs = await ActivityLog.find({
      entityType: "Comment",
      entityId: createRes.body.comment._id,
      action: "comment_added",
    });
    expect(logs).toHaveLength(1);
  });

  it("blocks a non-team-member at create and list — proves the four-hop check", async () => {
    const { token: ownerToken } = await registerUser("owner2@example.com");
    const { token: outsiderToken } = await registerUser(
      "outsider2@example.com",
    );
    const team = await createTeam(ownerToken, "Team 2");
    const project = await createProject(ownerToken, team._id, "Project B");
    const task = await createTask(ownerToken, project._id, "Task B");

    const createRes = await request(app)
      .post(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${outsiderToken}`)
      .send({ body: "Should fail" });
    expect(createRes.status).toBe(403);

    const listRes = await request(app)
      .get(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(listRes.status).toBe(403);
  });

  it("delete works for the comment's own author", async () => {
    const { token } = await registerUser("owner3@example.com");
    const team = await createTeam(token, "Team 3");
    const project = await createProject(token, team._id, "Project C");
    const task = await createTask(token, project._id, "Task C");

    const createRes = await request(app)
      .post(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "Delete me" });
    const commentId = createRes.body.comment._id;

    const deleteRes = await request(app)
      .delete(`/api/comments/${commentId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(deleteRes.status).toBe(200);

    const listRes = await request(app)
      .get(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.body.comments).toHaveLength(0);

    const logs = await ActivityLog.find({
      entityType: "Comment",
      entityId: commentId,
      action: "comment_deleted",
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]!.metadata).toMatchObject({ task: task._id });
  });

  it("blocks delete for a team member who is neither the author nor an admin", async () => {
    const { token: ownerToken } = await registerUser("owner4@example.com");
    const { userId: member4Id, token: memberToken } = await registerUser(
      "member4@example.com",
    );
    const team = await createTeam(ownerToken, "Team 4");

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: member4Id });

    const project = await createProject(ownerToken, team._id, "Project D");
    const task = await createTask(ownerToken, project._id, "Task D");

    const createRes = await request(app)
      .post(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ body: "Owner's comment" });
    const commentId = createRes.body.comment._id;

    const deleteRes = await request(app)
      .delete(`/api/comments/${commentId}`)
      .set("Authorization", `Bearer ${memberToken}`);
    expect(deleteRes.status).toBe(403);
  });

  it("lets a team admin (not the author) delete another member's comment — proves the OR rule", async () => {
    const { token: ownerToken } = await registerUser("owner5@example.com");
    const { userId: member5Id, token: memberToken } = await registerUser(
      "member5@example.com",
    );
    const team = await createTeam(ownerToken, "Team 5");

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: member5Id });

    const project = await createProject(ownerToken, team._id, "Project E");
    const task = await createTask(ownerToken, project._id, "Task E");

    const createRes = await request(app)
      .post(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ body: "Member's comment" });
    const commentId = createRes.body.comment._id;

    // ownerToken belongs to the team's sole admin, not the comment's author
    const deleteRes = await request(app)
      .delete(`/api/comments/${commentId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(deleteRes.status).toBe(200);
  });

  it("paginates with a cursor, walking through all pages with no duplicates or gaps", async () => {
    const { token } = await registerUser("owner6@example.com");
    const team = await createTeam(token, "Team 6");
    const project = await createProject(token, team._id, "Project F");
    const task = await createTask(token, project._id, "Task F");

    for (let i = 1; i <= 5; i++) {
      await request(app)
        .post(`/api/tasks/${task._id}/comments`)
        .set("Authorization", `Bearer ${token}`)
        .send({ body: `Comment ${i}` });
    }

    const seenBodies: string[] = [];
    let cursor: string | undefined;
    let pages = 0;

    do {
      const res = await request(app)
        .get(`/api/tasks/${task._id}/comments`)
        .query({ limit: 2, ...(cursor ? { cursor } : {}) })
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      seenBodies.push(...res.body.comments.map((c: any) => c.body));
      cursor = res.body.nextCursor ?? undefined;
      pages++;
      expect(pages).toBeLessThanOrEqual(10); // guard against an infinite loop on a bug
    } while (cursor);

    expect(pages).toBe(3); // 2 + 2 + 1
    expect(seenBodies).toEqual([
      "Comment 1",
      "Comment 2",
      "Comment 3",
      "Comment 4",
      "Comment 5",
    ]);
  });
});
