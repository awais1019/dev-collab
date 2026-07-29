import { jest } from "@jest/globals";
import request from "supertest";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { notificationQueue } from "../src/jobs/queues/notification.queue.js";

beforeAll(async () => {
  await connectTestDB();
}, 60000);

beforeEach(() => {
  // assignee changes and comments both enqueue a notification job — mock it
  // so these tests don't depend on a real Redis connection. Enqueue argument
  // assertions live in tests/notification.test.ts.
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
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name: "Test User", email, password: "password123" });
  return { userId: res.body.user.id, token: res.body.accessToken };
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

describe("Task activity feed", () => {
  it("returns status + assignee changes newest-first, excludes comment_added", async () => {
    const { token: ownerToken, userId: ownerId } =
      await registerUser("owner1@example.com");
    const { userId: memberUserId } = await registerUser("member1@example.com");
    const team = await createTeam(ownerToken, "Team 1");

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "member1@example.com" });

    const project = await createProject(ownerToken, team._id, "Project A");
    const task = await createTask(ownerToken, project._id, "Task A");

    // sequence: status change, then assignee change, then a comment
    const statusRes = await request(app)
      .patch(`/api/tasks/${task._id}/status`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ status: "in-progress" });
    expect(statusRes.status).toBe(200);

    const assigneesRes = await request(app)
      .patch(`/api/tasks/${task._id}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [memberUserId] });
    expect(assigneesRes.status).toBe(200);

    const commentRes = await request(app)
      .post(`/api/tasks/${task._id}/comments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ body: "A comment" });
    expect(commentRes.status).toBe(201);

    const activityRes = await request(app)
      .get(`/api/tasks/${task._id}/activity`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(activityRes.status).toBe(200);

    // comment_added is excluded (entityType:'Comment', out of scope for this
    // task-entity feed) — only the two Task-entity rows come back
    expect(activityRes.body.activities).toHaveLength(2);

    // newest-first: assignee change before status change
    const [first, second] = activityRes.body.activities;
    expect(first.action).toBe("task.assignees_changed");
    expect(first.metadata).toMatchObject({ assignees: [memberUserId] });
    expect(first.actorName).toBeTruthy();
    expect(first.actor).toBe(ownerId);
    expect(second.action).toBe("task.status_changed");
    expect(second.metadata).toMatchObject({ from: "todo", to: "in-progress" });

    expect(activityRes.body.nextCursor).toBeNull();
  });

  it("blocks a non-team-member — proves requireTaskAccess reuse", async () => {
    const { token: ownerToken } = await registerUser("owner2@example.com");
    const { token: outsiderToken } = await registerUser(
      "outsider2@example.com",
    );
    const team = await createTeam(ownerToken, "Team 2");
    const project = await createProject(ownerToken, team._id, "Project B");
    const task = await createTask(ownerToken, project._id, "Task B");

    const res = await request(app)
      .get(`/api/tasks/${task._id}/activity`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(res.status).toBe(403);
  });

  it("paginates with a cursor, walking through all pages with no duplicates or gaps", async () => {
    const { token } = await registerUser("owner3@example.com");
    const team = await createTeam(token, "Team 3");
    const project = await createProject(token, team._id, "Project C");
    const task = await createTask(token, project._id, "Task C");

    // 5 status changes, alternating so each is a valid transition
    const statuses = [
      "in-progress",
      "done",
      "todo",
      "in-progress",
      "done",
    ] as const;
    for (const status of statuses) {
      const res = await request(app)
        .patch(`/api/tasks/${task._id}/status`)
        .set("Authorization", `Bearer ${token}`)
        .send({ status });
      expect(res.status).toBe(200);
    }

    const seenTos: string[] = [];
    let cursor: string | undefined;
    let pages = 0;

    do {
      const res = await request(app)
        .get(`/api/tasks/${task._id}/activity`)
        .query({ limit: 2, ...(cursor ? { cursor } : {}) })
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      seenTos.push(...res.body.activities.map((a: any) => a.metadata.to));
      cursor = res.body.nextCursor ?? undefined;
      pages++;
      expect(pages).toBeLessThanOrEqual(10); // guard against an infinite loop on a bug
    } while (cursor);

    expect(pages).toBe(3); // 2 + 2 + 1
    // newest-first, so the walk sees the statuses in reverse application order
    expect(seenTos).toEqual([...statuses].reverse());
  });
});
