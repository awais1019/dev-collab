import { jest } from "@jest/globals";
import request from "supertest";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { User } from "../src/models/user.model.js";
import { signAccessToken } from "../src/utils/jwt.js";
import { notificationQueue } from "../src/jobs/queues/notification.queue.js";
import { Notification } from "../src/models/notification.model.js";

beforeAll(async () => {
  await connectTestDB();
}, 60000);

afterAll(async () => {
  await disconnectTestDB();
});

afterEach(async () => {
  await clearTestDB();
  jest.restoreAllMocks();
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

async function addMember(ownerToken: string, teamId: string, userId: string) {
  await request(app)
    .post(`/api/teams/${teamId}/members`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ userId });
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

// job.name + job.data pairs the mock was called with
function addCallsFor(spy: any, jobName: string) {
  return spy.mock.calls
    .filter((call: any[]) => call[0] === jobName)
    .map((call: any[]) => call[1]);
}

describe("Notifications — enqueue triggers", () => {
  it("enqueues task_assigned once per newly added assignee, not for people already assigned", async () => {
    const { token: ownerToken, userId: ownerId } =
      await registerUser("owner1@example.com");
    const { userId: memberAId } = await registerUser("membera1@example.com");
    const { userId: memberBId } = await registerUser("memberb1@example.com");
    const team = await createTeam(ownerToken, "Team 1");
    await addMember(ownerToken, team._id, memberAId);
    await addMember(ownerToken, team._id, memberBId);
    const project = await createProject(ownerToken, team._id, "Project A");
    const task = await createTask(ownerToken, project._id, "Task A");

    const addSpy = jest
      .spyOn(notificationQueue, "add")
      .mockResolvedValue({} as any);

    await request(app)
      .patch(`/api/tasks/${task._id}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [memberAId] });

    let calls = addCallsFor(addSpy, "task_assigned");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      recipientId: memberAId,
      taskId: task._id,
      assignedBy: ownerId,
    });

    // memberA is already assigned — re-sending [A, B] should only notify B
    await request(app)
      .patch(`/api/tasks/${task._id}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [memberAId, memberBId] });

    calls = addCallsFor(addSpy, "task_assigned");
    expect(calls).toHaveLength(2); // 1 from the first call + 1 new
    expect(calls[1]).toMatchObject({
      recipientId: memberBId,
      taskId: task._id,
      assignedBy: ownerId,
    });
  });

  it("enqueues new_comment for the task's assignees, excluding the comment's own author", async () => {
    const { token: ownerToken } = await registerUser("owner2@example.com");
    const { userId: memberAId, token: memberAToken } = await registerUser(
      "membera2@example.com",
    );
    const { userId: memberBId } = await registerUser("memberb2@example.com");
    const team = await createTeam(ownerToken, "Team 2");
    await addMember(ownerToken, team._id, memberAId);
    await addMember(ownerToken, team._id, memberBId);
    const project = await createProject(ownerToken, team._id, "Project B");
    const task = await createTask(ownerToken, project._id, "Task B");

    const addSpy = jest
      .spyOn(notificationQueue, "add")
      .mockResolvedValue({} as any);

    await request(app)
      .patch(`/api/tasks/${task._id}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [memberAId, memberBId] });

    addSpy.mockClear(); // isolate the comment's enqueue calls from the assignee setup above

    // memberA (one of the assignees) posts a comment on their own task
    const commentRes = await request(app)
      .post(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${memberAToken}`)
      .send({ body: "Looks good" });

    const calls = addCallsFor(addSpy, "new_comment");
    expect(calls).toHaveLength(1); // only memberB — memberA is the author, excluded
    expect(calls[0]).toMatchObject({
      recipientId: memberBId,
      taskId: task._id,
      commentId: commentRes.body.comment._id,
      authorId: memberAId,
    });
  });

  it("enqueues task_assigned for every assignee provided at creation time, and nothing for an unassigned create", async () => {
    const { token: ownerToken, userId: ownerId } =
      await registerUser("owner6@example.com");
    const { userId: memberAId } = await registerUser("membera6@example.com");
    const { userId: memberBId } = await registerUser("memberb6@example.com");
    const team = await createTeam(ownerToken, "Team 6");
    await addMember(ownerToken, team._id, memberAId);
    await addMember(ownerToken, team._id, memberBId);
    const project = await createProject(ownerToken, team._id, "Project D");

    const addSpy = jest
      .spyOn(notificationQueue, "add")
      .mockResolvedValue({} as any);

    const res = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Task D", assignees: [memberAId, memberBId] });
    expect(res.status).toBe(201);

    const calls = addCallsFor(addSpy, "task_assigned");
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({
      recipientId: memberAId,
      taskId: res.body.task._id,
      assignedBy: ownerId,
    });
    expect(calls[1]).toMatchObject({
      recipientId: memberBId,
      taskId: res.body.task._id,
      assignedBy: ownerId,
    });

    addSpy.mockClear();
    await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "No assignees" });
    expect(addCallsFor(addSpy, "task_assigned")).toHaveLength(0);
  });
});

describe("Notifications — REST endpoints", () => {
  it("lists only the requesting user's own notifications, most-recent-first, with cursor pagination", async () => {
    const { userId, token } = await registerUser("owner3@example.com");
    const { userId: otherUserId } = await registerUser("other3@example.com");

    // insert directly via the model — bypasses the queue entirely
    for (let i = 1; i <= 5; i++) {
      await Notification.create({
        recipient: userId,
        type: "task_assigned",
        payload: { i },
      });
    }
    await Notification.create({
      recipient: otherUserId,
      type: "task_assigned",
      payload: {},
    });

    const seen: number[] = [];
    let cursor: string | undefined;
    let pages = 0;

    do {
      const res = await request(app)
        .get("/api/notifications")
        .query({ limit: 2, ...(cursor ? { cursor } : {}) })
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      for (const n of res.body.notifications) {
        expect(n.recipient).toBe(userId); // never the other user's notification
        seen.push(n.payload.i);
      }
      cursor = res.body.nextCursor ?? undefined;
      pages++;
      expect(pages).toBeLessThanOrEqual(10);
    } while (cursor);

    expect(pages).toBe(3); // 2 + 2 + 1
    expect(seen).toEqual([5, 4, 3, 2, 1]); // most-recent-first
  });

  it("marks a single notification read, and blocks marking another user's notification", async () => {
    const { userId, token } = await registerUser("owner4@example.com");
    const { token: otherToken } = await registerUser("other4@example.com");

    const notification = await Notification.create({
      recipient: userId,
      type: "task_assigned",
      payload: {},
    });

    const forbiddenRes = await request(app)
      .patch(`/api/notifications/${notification._id}/read`)
      .set("Authorization", `Bearer ${otherToken}`);
    expect(forbiddenRes.status).toBe(403);

    const okRes = await request(app)
      .patch(`/api/notifications/${notification._id}/read`)
      .set("Authorization", `Bearer ${token}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.notification.read).toBe(true);
  });

  it("marks all of the user's unread notifications read in one call", async () => {
    const { userId, token } = await registerUser("owner5@example.com");
    await Notification.create([
      { recipient: userId, type: "task_assigned", payload: {} },
      { recipient: userId, type: "new_comment", payload: {} },
    ]);

    const res = await request(app)
      .patch("/api/notifications/read-all")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);

    const remaining = await Notification.find({
      recipient: userId,
      read: false,
    });
    expect(remaining).toHaveLength(0);
  });
});
