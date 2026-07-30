import { jest } from "@jest/globals";
import request from "supertest";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { ActivityLog } from "../src/models/activityLog.model.js";
import { notificationQueue } from "../src/jobs/queues/notification.queue.js";

beforeAll(async () => {
  await connectTestDB();
}, 60000);

beforeEach(() => {
  // assignee changes enqueue a notification job — mock it so these tests
  // don't depend on (or wait on) a real Redis connection. Enqueue argument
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

describe("Tasks", () => {
  it("team member can create, list, get, and edit a task", async () => {
    const { token } = await registerUser("owner1@example.com");
    const team = await createTeam(token, "Team 1");
    const project = await createProject(token, team._id, "Project A");

    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task A" });
    expect(createRes.status).toBe(201);
    const taskId = createRes.body.task._id;

    const listRes = await request(app)
      .get(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.tasks).toHaveLength(1);

    const getRes = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.task.title).toBe("Task A");

    const updateRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task A updated" });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.task.title).toBe("Task A updated");
  });

  it("blocks a non-team-member at create, list, get, and update — proves the three-hop check", async () => {
    const { token: ownerToken } = await registerUser("owner2@example.com");
    const { token: outsiderToken } = await registerUser(
      "outsider2@example.com",
    );
    const team = await createTeam(ownerToken, "Team 2");
    const project = await createProject(ownerToken, team._id, "Project B");

    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${outsiderToken}`)
      .send({ title: "Should Fail" });
    expect(createRes.status).toBe(403);

    const listRes = await request(app)
      .get(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(listRes.status).toBe(403);

    const ownerCreateRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Task B" });
    const taskId = ownerCreateRes.body.task._id;

    const getRes = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(getRes.status).toBe(403);

    const updateRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${outsiderToken}`)
      .send({ title: "Hijacked" });
    expect(updateRes.status).toBe(403);
  });

  it("status change writes an ActivityLog entry", async () => {
    const { token } = await registerUser("owner3@example.com");
    const team = await createTeam(token, "Team 3");
    const project = await createProject(token, team._id, "Project C");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task C" });
    const taskId = createRes.body.task._id;

    const statusRes = await request(app)
      .patch(`/api/tasks/${taskId}/status`)
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "in-progress" });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.task.status).toBe("in-progress");

    const logs = await ActivityLog.find({
      entityType: "Task",
      entityId: taskId,
      action: "task.status_changed",
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]!.metadata).toMatchObject({
      from: "todo",
      to: "in-progress",
    });
  });

  it("assignee change writes an ActivityLog entry", async () => {
    const { token: ownerToken } = await registerUser("owner4@example.com");
    const { userId: memberUserId } = await registerUser("member4@example.com");
    const team = await createTeam(ownerToken, "Team 4");

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: memberUserId });

    const project = await createProject(ownerToken, team._id, "Project D");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Task D" });
    const taskId = createRes.body.task._id;

    const assigneesRes = await request(app)
      .patch(`/api/tasks/${taskId}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [memberUserId] });
    expect(assigneesRes.status).toBe(200);
    expect(assigneesRes.body.task.assignees).toEqual([memberUserId]);

    const logs = await ActivityLog.find({
      entityType: "Task",
      entityId: taskId,
      action: "task.assignees_changed",
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]!.metadata).toMatchObject({ assignees: [memberUserId] });
  });

  it("rejects assigning a user who is not a member of the task's team", async () => {
    const { token: ownerToken } = await registerUser("owner5@example.com");
    const { userId: outsiderUserId } = await registerUser(
      "outsider5@example.com",
    );
    const team = await createTeam(ownerToken, "Team 5");
    const project = await createProject(ownerToken, team._id, "Project E");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Task E" });
    const taskId = createRes.body.task._id;

    const assigneesRes = await request(app)
      .patch(`/api/tasks/${taskId}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [outsiderUserId] });
    expect(assigneesRes.status).toBe(400);
  });

  it("delete removes the task", async () => {
    const { token } = await registerUser("owner6@example.com");
    const team = await createTeam(token, "Team 6");
    const project = await createProject(token, team._id, "Project F");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task F" });
    const taskId = createRes.body.task._id;

    const deleteRes = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(deleteRes.status).toBe(200);

    const getRes = await request(app)
      .get(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(getRes.status).toBe(404);
  });

  it("blocks a plain team member (not admin, not assignee, not project owner) from editing/deleting a task", async () => {
    const { token: ownerToken } = await registerUser("owner8@example.com");
    const { userId: member8Id, token: memberToken } = await registerUser(
      "member8@example.com",
    );
    const team = await createTeam(ownerToken, "Team 8");

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: member8Id });

    const project = await createProject(ownerToken, team._id, "Project H");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Task H" });
    const taskId = createRes.body.task._id;

    const updateRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Hijacked" });
    expect(updateRes.status).toBe(403);

    const deleteRes = await request(app)
      .delete(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`);
    expect(deleteRes.status).toBe(403);
  });

  it("lets a task assignee (who is neither team admin nor project owner) edit the task — proves the OR rule", async () => {
    const { token: ownerToken } = await registerUser("owner9@example.com");
    const { userId: memberUserId, token: memberToken } = await registerUser(
      "member9@example.com",
    );
    const team = await createTeam(ownerToken, "Team 9");

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: memberUserId });

    const project = await createProject(ownerToken, team._id, "Project I");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Task I" });
    const taskId = createRes.body.task._id;

    // still blocked before being assigned
    const blockedRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Should still fail" });
    expect(blockedRes.status).toBe(403);

    await request(app)
      .patch(`/api/tasks/${taskId}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [memberUserId] });

    const updateRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Task I updated by assignee" });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.task.title).toBe("Task I updated by assignee");
  });

  it("filters by ?status= using the compound index", async () => {
    const { token } = await registerUser("owner7@example.com");
    const team = await createTeam(token, "Team 7");
    const project = await createProject(token, team._id, "Project G");

    const t1 = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task G1" });
    await request(app)
      .patch(`/api/tasks/${t1.body.task._id}/status`)
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "done" });

    await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task G2" });

    const doneList = await request(app)
      .get(`/api/projects/${project._id}/tasks?status=done`)
      .set("Authorization", `Bearer ${token}`);
    expect(doneList.body.tasks).toHaveLength(1);
    expect(doneList.body.tasks[0].title).toBe("Task G1");
  });
});
