import { jest } from "@jest/globals";
import request from "supertest";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { ActivityLog } from "../src/models/activityLog.model.js";
import { Task } from "../src/models/task.model.js";
import { Types } from "mongoose";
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

  it("creating a task writes a task.created ActivityLog entry", async () => {
    const { token, userId } = await registerUser("owner10@example.com");
    const team = await createTeam(token, "Team 10");
    const project = await createProject(token, team._id, "Project J");

    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task J" });
    const taskId = createRes.body.task._id;

    const logs = await ActivityLog.find({
      entityType: "Task",
      entityId: taskId,
      action: "task.created",
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]!.actor.toString()).toBe(userId);
  });

  it("changing priority writes a task.priority_changed entry only when priority actually changes", async () => {
    const { token } = await registerUser("owner11@example.com");
    const team = await createTeam(token, "Team 11");
    const project = await createProject(token, team._id, "Project K");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task K", priority: 3 });
    const taskId = createRes.body.task._id;

    // editing title only — priority unchanged, no log expected
    await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task K renamed" });
    const noChangeLogs = await ActivityLog.find({
      entityType: "Task",
      entityId: taskId,
      action: "task.priority_changed",
    });
    expect(noChangeLogs).toHaveLength(0);

    // now actually change priority
    const priorityRes = await request(app)
      .patch(`/api/tasks/${taskId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ priority: 5 });
    expect(priorityRes.status).toBe(200);

    const logs = await ActivityLog.find({
      entityType: "Task",
      entityId: taskId,
      action: "task.priority_changed",
    });
    expect(logs).toHaveLength(1);
    expect(logs[0]!.metadata).toMatchObject({ from: 3, to: 5 });
  });

  it("uploading and deleting an attachment writes ActivityLog entries", async () => {
    const { token } = await registerUser("owner12@example.com");
    const team = await createTeam(token, "Team 12");
    const project = await createProject(token, team._id, "Project L");
    const createRes = await request(app)
      .post(`/api/projects/${project._id}/tasks`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Task L" });
    const taskId = createRes.body.task._id;

    const uploadRes = await request(app)
      .post(`/api/tasks/${taskId}/attachments`)
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("hello"), {
        filename: "notes.txt",
        contentType: "text/plain",
      });
    expect(uploadRes.status).toBe(201);
    const attachmentId = uploadRes.body.task.attachments[0]._id;

    const uploadLogs = await ActivityLog.find({
      entityType: "Task",
      entityId: taskId,
      action: "task.attachment_uploaded",
    });
    expect(uploadLogs).toHaveLength(1);
    expect(uploadLogs[0]!.metadata).toMatchObject({ filename: "notes.txt" });

    const deleteRes = await request(app)
      .delete(`/api/tasks/${taskId}/attachments/${attachmentId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(deleteRes.status).toBe(200);

    const removeLogs = await ActivityLog.find({
      entityType: "Task",
      entityId: taskId,
      action: "task.attachment_removed",
    });
    expect(removeLogs).toHaveLength(1);
    expect(removeLogs[0]!.metadata).toMatchObject({ filename: "notes.txt" });
  });

  describe("GET /api/projects/:projectId/tasks (search + pagination + counts)", () => {
    it("returns commentCount and attachmentCount alongside each task", async () => {
      const { token } = await registerUser("owner13@example.com");
      const team = await createTeam(token, "Team 13");
      const project = await createProject(token, team._id, "Project M");
      const createRes = await request(app)
        .post(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Task M" });
      const taskId = createRes.body.task._id;

      await request(app)
        .post(`/api/tasks/${taskId}/comments`)
        .set("Authorization", `Bearer ${token}`)
        .send({ body: "A comment" });
      await request(app)
        .post(`/api/tasks/${taskId}/attachments`)
        .set("Authorization", `Bearer ${token}`)
        .attach("file", Buffer.from("hi"), {
          filename: "a.txt",
          contentType: "text/plain",
        });

      const res = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.tasks[0].commentCount).toBe(1);
      expect(res.body.tasks[0].attachmentCount).toBe(1);
      // list-item shape drops the full embedded attachments array
      expect(res.body.tasks[0].attachments).toBeUndefined();
    });

    it("doesn't crash on a legacy task document with no attachments field at all", async () => {
      // regression test: $size throws on a genuinely MISSING field (not
      // just an empty array) — a real bug found via a pre-Day-13 seeded
      // task that predates the attachments field. Task.collection.insertOne
      // bypasses Mongoose's schema defaults entirely (unlike Task.create,
      // which would always add attachments:[]), the only way to reproduce
      // a document that's actually missing the key.
      const { token } = await registerUser("owner19@example.com");
      const team = await createTeam(token, "Team 19");
      const project = await createProject(token, team._id, "Project S");

      await Task.collection.insertOne({
        title: "Legacy task with no attachments field",
        project: new Types.ObjectId(project._id),
        assignees: [],
        status: "todo",
        priority: 3,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.tasks[0].attachmentCount).toBe(0);
    });

    it("matches search against title or description", async () => {
      const { token } = await registerUser("owner14@example.com");
      const team = await createTeam(token, "Team 14");
      const project = await createProject(token, team._id, "Project N");
      await request(app)
        .post(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Zephyr rewrite", description: "unrelated text" });
      await request(app)
        .post(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Other task", description: "mentions zephyr here" });

      const res = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .query({ search: "zephyr" })
        .set("Authorization", `Bearer ${token}`);
      expect(res.body.total).toBe(2);

      const noMatch = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .query({ search: "nonexistentxyz" })
        .set("Authorization", `Bearer ${token}`);
      expect(noMatch.body.total).toBe(0);
    });

    it("paginates with page/pageSize and reports an accurate total", async () => {
      const { token } = await registerUser("owner15@example.com");
      const team = await createTeam(token, "Team 15");
      const project = await createProject(token, team._id, "Project O");
      for (let i = 1; i <= 5; i++) {
        await request(app)
          .post(`/api/projects/${project._id}/tasks`)
          .set("Authorization", `Bearer ${token}`)
          .send({ title: `Task ${i}` });
      }

      const page1 = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .query({ page: 1, pageSize: 2 })
        .set("Authorization", `Bearer ${token}`);
      expect(page1.body.tasks).toHaveLength(2);
      expect(page1.body.total).toBe(5);
      expect(page1.body.page).toBe(1);
      expect(page1.body.pageSize).toBe(2);

      const page3 = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .query({ page: 3, pageSize: 2 })
        .set("Authorization", `Bearer ${token}`);
      expect(page3.body.tasks).toHaveLength(1);
    });

    it("sorts by priority", async () => {
      const { token } = await registerUser("owner16@example.com");
      const team = await createTeam(token, "Team 16");
      const project = await createProject(token, team._id, "Project P");
      await request(app)
        .post(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Low priority", priority: 1 });
      await request(app)
        .post(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "High priority", priority: 5 });

      const asc = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .query({ sortBy: "priority", sortOrder: "asc" })
        .set("Authorization", `Bearer ${token}`);
      expect(asc.body.tasks.map((t: any) => t.title)).toEqual([
        "Low priority",
        "High priority",
      ]);

      const desc = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .query({ sortBy: "priority", sortOrder: "desc" })
        .set("Authorization", `Bearer ${token}`);
      expect(desc.body.tasks.map((t: any) => t.title)).toEqual([
        "High priority",
        "Low priority",
      ]);
    });

    it("defaults to createdAt desc (newest first) when sortBy is omitted", async () => {
      const { token } = await registerUser("owner17@example.com");
      const team = await createTeam(token, "Team 17");
      const project = await createProject(token, team._id, "Project Q");
      await request(app)
        .post(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Created First" });
      await request(app)
        .post(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Created Second" });

      const res = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .set("Authorization", `Bearer ${token}`);

      expect(res.body.tasks.map((t: any) => t.title)).toEqual([
        "Created Second",
        "Created First",
      ]);
    });

    it("rejects an invalid page value with 400", async () => {
      const { token } = await registerUser("owner18@example.com");
      const team = await createTeam(token, "Team 18");
      const project = await createProject(token, team._id, "Project R");

      const res = await request(app)
        .get(`/api/projects/${project._id}/tasks`)
        .query({ page: 0 })
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(400);
    });
  });
});
