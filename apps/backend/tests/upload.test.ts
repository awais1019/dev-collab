import { jest } from "@jest/globals";
import request from "supertest";
import fs from "node:fs";
import path from "node:path";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";
import { notificationQueue } from "../src/jobs/queues/notification.queue.js";

beforeAll(async () => {
  await connectTestDB();
}, 60000);

beforeEach(() => {
  // the last test below assigns a task, which enqueues a notification job —
  // mock it so this suite doesn't depend on a real Redis connection, same
  // as task.test.ts/comment.test.ts.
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

async function addMember(ownerToken: string, teamId: string, email: string) {
  await request(app)
    .post(`/api/teams/${teamId}/members`)
    .set("Authorization", `Bearer ${ownerToken}`)
    .send({ email });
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

function avatarDiskPath(avatarUrl: string) {
  return path.join(
    process.cwd(),
    "uploads",
    "avatars",
    path.basename(avatarUrl),
  );
}

describe("Avatar upload", () => {
  it("uploads an avatar and GET /me reflects the new avatarUrl", async () => {
    const { token } = await registerUser("avatar1@example.com");

    const uploadRes = await request(app)
      .patch("/api/auth/me/avatar")
      .set("Authorization", `Bearer ${token}`)
      .attach("avatar", Buffer.from("fake jpeg bytes"), {
        filename: "photo.jpg",
        contentType: "image/jpeg",
      });
    expect(uploadRes.status).toBe(200);
    expect(uploadRes.body.user.avatarUrl).toMatch(/^\/uploads\/avatars\//);
    expect(fs.existsSync(avatarDiskPath(uploadRes.body.user.avatarUrl))).toBe(
      true,
    );

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);
    expect(meRes.body.user.avatarUrl).toBe(uploadRes.body.user.avatarUrl);
  });

  it("replacing an avatar deletes the old file from disk", async () => {
    const { token } = await registerUser("avatar2@example.com");

    const firstRes = await request(app)
      .patch("/api/auth/me/avatar")
      .set("Authorization", `Bearer ${token}`)
      .attach("avatar", Buffer.from("first"), {
        filename: "first.jpg",
        contentType: "image/jpeg",
      });
    const firstPath = avatarDiskPath(firstRes.body.user.avatarUrl);
    expect(fs.existsSync(firstPath)).toBe(true);

    const secondRes = await request(app)
      .patch("/api/auth/me/avatar")
      .set("Authorization", `Bearer ${token}`)
      .attach("avatar", Buffer.from("second"), {
        filename: "second.jpg",
        contentType: "image/jpeg",
      });
    expect(secondRes.status).toBe(200);
    expect(secondRes.body.user.avatarUrl).not.toBe(
      firstRes.body.user.avatarUrl,
    );

    // old file gone, new file present
    expect(fs.existsSync(firstPath)).toBe(false);
    expect(fs.existsSync(avatarDiskPath(secondRes.body.user.avatarUrl))).toBe(
      true,
    );
  });

  it("rejects an oversized avatar with 400", async () => {
    const { token } = await registerUser("avatar3@example.com");
    const oversized = Buffer.alloc(3 * 1024 * 1024); // over the 2MB limit

    const res = await request(app)
      .patch("/api/auth/me/avatar")
      .set("Authorization", `Bearer ${token}`)
      .attach("avatar", oversized, {
        filename: "big.jpg",
        contentType: "image/jpeg",
      });
    expect(res.status).toBe(400);
  });

  it("rejects a non-image avatar with 400", async () => {
    const { token } = await registerUser("avatar4@example.com");

    const res = await request(app)
      .patch("/api/auth/me/avatar")
      .set("Authorization", `Bearer ${token}`)
      .attach("avatar", Buffer.from("not an image"), {
        filename: "malware.exe",
        contentType: "application/x-msdownload",
      });
    expect(res.status).toBe(400);
  });
});

describe("Task attachments", () => {
  it("a team member can upload an attachment and it appears on the task", async () => {
    const { token } = await registerUser("attach1@example.com");
    const team = await createTeam(token, "Team 1");
    const project = await createProject(token, team._id, "Project A");
    const task = await createTask(token, project._id, "Task A");

    const res = await request(app)
      .post(`/api/tasks/${task._id}/attachments`)
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("report contents"), {
        filename: "report.txt",
        contentType: "text/plain",
      });
    expect(res.status).toBe(201);
    expect(res.body.task.attachments).toHaveLength(1);
    expect(res.body.task.attachments[0].originalName).toBe("report.txt");
  });

  it("rejects a disallowed file type with 400", async () => {
    const { token } = await registerUser("attach2@example.com");
    const team = await createTeam(token, "Team 2");
    const project = await createProject(token, team._id, "Project B");
    const task = await createTask(token, project._id, "Task B");

    const res = await request(app)
      .post(`/api/tasks/${task._id}/attachments`)
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("zip contents"), {
        filename: "archive.zip",
        contentType: "application/zip",
      });
    expect(res.status).toBe(400);
  });

  it("blocks a non-team-member from uploading, downloading, and deleting", async () => {
    const { token: ownerToken } = await registerUser("attach3@example.com");
    const { token: outsiderToken } = await registerUser(
      "outsider3@example.com",
    );
    const team = await createTeam(ownerToken, "Team 3");
    const project = await createProject(ownerToken, team._id, "Project C");
    const task = await createTask(ownerToken, project._id, "Task C");

    const uploadRes = await request(app)
      .post(`/api/tasks/${task._id}/attachments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("file", Buffer.from("contents"), {
        filename: "notes.txt",
        contentType: "text/plain",
      });
    const attachmentId = uploadRes.body.task.attachments[0]._id;

    const outsiderUploadRes = await request(app)
      .post(`/api/tasks/${task._id}/attachments`)
      .set("Authorization", `Bearer ${outsiderToken}`)
      .attach("file", Buffer.from("contents"), {
        filename: "notes.txt",
        contentType: "text/plain",
      });
    expect(outsiderUploadRes.status).toBe(403);

    const downloadRes = await request(app)
      .get(`/api/tasks/${task._id}/attachments/${attachmentId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(downloadRes.status).toBe(403);

    const deleteRes = await request(app)
      .delete(`/api/tasks/${task._id}/attachments/${attachmentId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(deleteRes.status).toBe(403);
  });

  it("download returns the actual file bytes", async () => {
    const { token } = await registerUser("attach4@example.com");
    const team = await createTeam(token, "Team 4");
    const project = await createProject(token, team._id, "Project D");
    const task = await createTask(token, project._id, "Task D");

    const uploadRes = await request(app)
      .post(`/api/tasks/${task._id}/attachments`)
      .set("Authorization", `Bearer ${token}`)
      .attach("file", Buffer.from("exact file contents"), {
        filename: "notes.txt",
        contentType: "text/plain",
      });
    const attachmentId = uploadRes.body.task.attachments[0]._id;

    const downloadRes = await request(app)
      .get(`/api/tasks/${task._id}/attachments/${attachmentId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.text).toBe("exact file contents");
  });

  it("blocks a plain member from deleting, but an assignee CAN delete — proves the reused assertCanManageTask OR rule", async () => {
    const { token: ownerToken } = await registerUser("attach5@example.com");
    const { userId: memberId, token: memberToken } = await registerUser(
      "member5@example.com",
    );
    const team = await createTeam(ownerToken, "Team 5");
    await addMember(ownerToken, team._id, "member5@example.com");
    const project = await createProject(ownerToken, team._id, "Project E");
    const task = await createTask(ownerToken, project._id, "Task E");

    const uploadRes = await request(app)
      .post(`/api/tasks/${task._id}/attachments`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .attach("file", Buffer.from("contents"), {
        filename: "notes.txt",
        contentType: "text/plain",
      });
    const attachmentId = uploadRes.body.task.attachments[0]._id;

    // plain member (not admin/assignee/owner) — blocked
    const blockedRes = await request(app)
      .delete(`/api/tasks/${task._id}/attachments/${attachmentId}`)
      .set("Authorization", `Bearer ${memberToken}`);
    expect(blockedRes.status).toBe(403);

    // make them an assignee — now they CAN delete
    await request(app)
      .patch(`/api/tasks/${task._id}/assignees`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ assignees: [memberId] });

    const deleteRes = await request(app)
      .delete(`/api/tasks/${task._id}/attachments/${attachmentId}`)
      .set("Authorization", `Bearer ${memberToken}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.task.attachments).toHaveLength(0);
  });
});
