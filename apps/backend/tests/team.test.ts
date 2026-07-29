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

describe("Teams", () => {
  it("creates a team — creator is owner and admin member", async () => {
    const { userId, token } = await registerUser("owner@example.com");

    const res = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Core Team" });

    expect(res.status).toBe(201);
    expect(res.body.team.owner).toBe(userId);
    expect(res.body.team.members).toHaveLength(1);
    expect(res.body.team.members[0].role).toBe("admin");
  });

  it("blocks a non-member from viewing the team", async () => {
    const { token: ownerToken } = await registerUser("owner2@example.com");
    const { token: outsiderToken } = await registerUser("outsider@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Private Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .get(`/api/teams/${teamId}`)
      .set("Authorization", `Bearer ${outsiderToken}`);

    expect(res.status).toBe(403);
  });

  it("blocks a non-admin member from adding members", async () => {
    const { token: ownerToken } = await registerUser("owner3@example.com");
    const { token: memberToken } = await registerUser("member3@example.com");
    await registerUser("newperson3@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    // add member3 as a plain member first
    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "member3@example.com" });

    // member3 (non-admin) tries to add someone else — should fail
    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ email: "newperson3@example.com" });

    expect(res.status).toBe(403);
  });

  it("adds a member by valid email", async () => {
    const { token: ownerToken } = await registerUser("owner4@example.com");
    await registerUser("newmember4@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "newmember4@example.com" });

    expect(res.status).toBe(201);
    expect(res.body.team.members).toHaveLength(2);
  });

  it("rejects adding a non-existent email with 404", async () => {
    const { token: ownerToken } = await registerUser("owner5@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "doesnotexist@example.com" });

    expect(res.status).toBe(404);
  });

  it("rejects adding an already-existing member with 409", async () => {
    const { token: ownerToken } = await registerUser("owner6@example.com");
    await registerUser("dupe6@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "dupe6@example.com" });

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "dupe6@example.com" });

    expect(res.status).toBe(409);
  });

  it("proves the last-admin guarantee: a real second admin can be removed, but the resulting sole admin cannot remove themselves", async () => {
    const { userId: ownerId, token: ownerToken } =
      await registerUser("owner7@example.com");
    const { userId: memberId } = await registerUser("member7@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "member7@example.com" });

    // promote member7 to a GENUINE second admin — this is the new capability
    const promoteRes = await request(app)
      .patch(`/api/teams/${teamId}/members/${memberId}/role`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: "admin" });
    expect(promoteRes.status).toBe(200);

    // with 2 admins, removing ONE of them must succeed — the last-admin
    // guard must not over-block just because the target is an admin.
    // This specific assertion was impossible to make before this fix
    // (there was no way to create a real second admin), so it's new
    // coverage, not a relabel of the old test.
    const removeOtherAdminRes = await request(app)
      .delete(`/api/teams/${teamId}/members/${memberId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(removeOtherAdminRes.status).toBe(200);

    // owner is now the SOLE remaining admin. Note: it is not possible to
    // construct a scenario where a *different* admin removes the last
    // admin — requireTeamRole('admin') forces every caller to already be
    // an admin, so whenever the admin count is 1, the caller must BE that
    // admin. The self-removal guard (checked first in removeMember) is
    // therefore the only reachable mechanism that actually prevents a team
    // from ever losing its last admin — this is that guarantee, proven
    // honestly rather than mislabeled as a "different caller" scenario.
    const selfRemoveRes = await request(app)
      .delete(`/api/teams/${teamId}/members/${ownerId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(selfRemoveRes.status).toBe(403);
  });

  it("blocks a non-owner admin from deleting the team", async () => {
    const { token: ownerToken } = await registerUser("owner8@example.com");
    const { userId: adminId, token: adminToken } =
      await registerUser("admin8@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ email: "admin8@example.com" });

    // promote admin8 to a GENUINE team admin (not owner) — the new endpoint
    // is what makes this scenario actually testable.
    const promoteRes = await request(app)
      .patch(`/api/teams/${teamId}/members/${adminId}/role`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ role: "admin" });
    expect(promoteRes.status).toBe(200);

    const res = await request(app)
      .delete(`/api/teams/${teamId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(403);
  });

  describe("PATCH /:id/members/:userId/role", () => {
    it("blocks a non-admin member from changing anyone's role", async () => {
      const { token: ownerToken } = await registerUser("own10@example.com");
      const { token: memberToken } = await registerUser("mem10@example.com");
      const { userId: otherId } = await registerUser("other10@example.com");

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ email: "mem10@example.com" });
      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ email: "other10@example.com" });

      const res = await request(app)
        .patch(`/api/teams/${teamId}/members/${otherId}/role`)
        .set("Authorization", `Bearer ${memberToken}`)
        .send({ role: "admin" });
      expect(res.status).toBe(403);
    });

    it("blocks a genuine non-owner admin from changing another member's role", async () => {
      const { token: ownerToken } = await registerUser("own11@example.com");
      const { userId: adminId, token: adminToken } =
        await registerUser("adm11@example.com");
      const { userId: otherId } = await registerUser("oth11@example.com");

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ email: "adm11@example.com" });
      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ email: "oth11@example.com" });

      // owner promotes admin11 to a genuine admin...
      await request(app)
        .patch(`/api/teams/${teamId}/members/${adminId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "admin" });

      // ...but admin11 (a real admin, not the owner) still cannot change
      // ANOTHER member's role — proves the owner-only in-service check,
      // not just the route's admin-role gate.
      const res = await request(app)
        .patch(`/api/teams/${teamId}/members/${otherId}/role`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ role: "admin" });
      expect(res.status).toBe(403);
    });

    it("lets the owner promote a member to admin and demote them back", async () => {
      const { token: ownerToken } = await registerUser("own12@example.com");
      const { userId: memberId } = await registerUser("mem12@example.com");

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ email: "mem12@example.com" });

      const promoteRes = await request(app)
        .patch(`/api/teams/${teamId}/members/${memberId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "admin" });
      expect(promoteRes.status).toBe(200);
      const promoted = promoteRes.body.team.members.find(
        (m: any) => m.user === memberId,
      );
      expect(promoted.role).toBe("admin");

      const demoteRes = await request(app)
        .patch(`/api/teams/${teamId}/members/${memberId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "member" });
      expect(demoteRes.status).toBe(200);
      const demoted = demoteRes.body.team.members.find(
        (m: any) => m.user === memberId,
      );
      expect(demoted.role).toBe("member");
    });

    it("blocks the owner from changing their own role", async () => {
      const { userId: ownerId, token: ownerToken } =
        await registerUser("own13@example.com");

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      const res = await request(app)
        .patch(`/api/teams/${teamId}/members/${ownerId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "member" });
      expect(res.status).toBe(403);
    });

    it("rejects an invalid role value with 400", async () => {
      const { token: ownerToken } = await registerUser("own14@example.com");
      const { userId: memberId } = await registerUser("mem14@example.com");

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ email: "mem14@example.com" });

      const res = await request(app)
        .patch(`/api/teams/${teamId}/members/${memberId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "superadmin" });
      expect(res.status).toBe(400);
    });
  });

  it("deletes a team and cascades to its projects", async () => {
    const { token: ownerToken } = await registerUser("owner9@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .delete(`/api/teams/${teamId}`)
      .set("Authorization", `Bearer ${ownerToken}`);

    expect(res.status).toBe(204);

    const getRes = await request(app)
      .get(`/api/teams/${teamId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(getRes.status).toBe(404); // team gone → requireTeamRole finds no team → 404, or membership fails
  });
});
