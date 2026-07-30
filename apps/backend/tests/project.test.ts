import request from "supertest";
import app from "../src/app.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";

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

describe("Projects", () => {
  it("team member can list and create projects under their team", async () => {
    const { token } = await registerUser("owner1@example.com");
    const team = await createTeam(token, "Team 1");

    const createRes = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Project A" });
    expect(createRes.status).toBe(201);

    const listRes = await request(app)
      .get(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.projects).toHaveLength(1);
  });

  it("blocks a non-team-member from viewing or creating projects", async () => {
    const { token: ownerToken } = await registerUser("owner2@example.com");
    const { token: outsiderToken } = await registerUser(
      "outsider2@example.com",
    );
    const team = await createTeam(ownerToken, "Team 2");

    const listRes = await request(app)
      .get(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(listRes.status).toBe(403);

    const createRes = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${outsiderToken}`)
      .send({ title: "Should Fail" });
    expect(createRes.status).toBe(403);
  });

  it("auto-sets owner to the creator", async () => {
    const { userId, token } = await registerUser("owner3@example.com");
    const team = await createTeam(token, "Team 3");

    const res = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Project C" });

    expect(res.body.project.owner).toBe(userId);
  });

  it("project owner can edit and archive their own project", async () => {
    const { token } = await registerUser("owner4@example.com");
    const team = await createTeam(token, "Team 4");
    const createRes = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Project D" });
    const projectId = createRes.body.project._id;

    const updateRes = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Project D updated" });
    expect(updateRes.status).toBe(200);

    const archiveRes = await request(app)
      .delete(`/api/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.project.status).toBe("archived");
  });

  it("blocks a non-owner, non-admin team member from editing someone else's project", async () => {
    const { token: ownerToken } = await registerUser("owner5@example.com");
    const { userId: member5Id, token: memberToken } = await registerUser(
      "member5@example.com",
    );
    const team = await createTeam(ownerToken, "Team 5");

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: member5Id });

    const createRes = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Project E" });
    const projectId = createRes.body.project._id;

    const res = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ title: "Hijacked" });
    expect(res.status).toBe(403);
  });

  it("team admin CAN edit/archive a project they do not own", async () => {
    const { token: ownerToken } = await registerUser("owner6@example.com");
    const { userId: adminId, token: adminToken } =
      await registerUser("admin6@example.com");
    const team = await createTeam(ownerToken, "Team 6");

    // owner creates the project (project.owner === ownerId, not admin6's id)
    const createRes = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Project F" });
    const projectId = createRes.body.project._id;

    await request(app)
      .post(`/api/teams/${team._id}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: adminId });

    // promote admin6 to a GENUINE team admin (not owner, not project owner) —
    // isolates the admin-override branch of assertCanManageProject for the
    // first time, independent of project ownership.
    const promoteRes = await request(app)
      .patch(`/api/teams/${team._id}/members/${adminId}/role`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: "admin" });
    expect(promoteRes.status).toBe(200);

    const res = await request(app)
      .patch(`/api/projects/${projectId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ title: "Admin edited" });
    expect(res.status).toBe(200);
  });

  it("excludes archived projects from default list, includes with includeArchived=true", async () => {
    const { token } = await registerUser("owner7@example.com");
    const team = await createTeam(token, "Team 7");
    const createRes = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Project G" });
    const projectId = createRes.body.project._id;

    await request(app)
      .delete(`/api/projects/${projectId}`)
      .set("Authorization", `Bearer ${token}`);

    const defaultList = await request(app)
      .get(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${token}`);
    expect(defaultList.body.projects).toHaveLength(0);

    const fullList = await request(app)
      .get(`/api/teams/${team._id}/projects?includeArchived=true`)
      .set("Authorization", `Bearer ${token}`);
    expect(fullList.body.projects).toHaveLength(1);
  });

  it("blocks access to a project under a team the user is not in, even with a valid unrelated token", async () => {
    const { token: ownerToken } = await registerUser("owner8@example.com");
    const { token: outsiderToken } = await registerUser(
      "outsider8@example.com",
    );
    const team = await createTeam(ownerToken, "Team 8");
    const createRes = await request(app)
      .post(`/api/teams/${team._id}/projects`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ title: "Project H" });
    const projectId = createRes.body.project._id;

    const res = await request(app)
      .get(`/api/projects/${projectId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(res.status).toBe(403);
  });
});
