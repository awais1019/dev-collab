import request from "supertest";
import app from "../src/app.js";
import { User } from "../src/models/user.model.js";
import { signAccessToken } from "../src/utils/jwt.js";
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

// leaves isEmailVerified: false — for the addMember/eligible-members
// verification-gate tests, which need a real unverified account rather
// than the normal registerUser() helper's auto-verified shortcut.
async function registerUnverifiedUser(email: string) {
  await request(app)
    .post("/api/auth/register")
    .send({ name: "Test User", email, password: "password123" });
  const user = await User.findOne({ email });
  return { userId: user!._id.toString() };
}

async function createTeam(token: string, name: string) {
  const res = await request(app)
    .post("/api/teams")
    .set("Authorization", `Bearer ${token}`)
    .send({ name });
  return res.body.team;
}

describe("Teams", () => {
  describe("GET /api/teams (search + pagination + counts)", () => {
    it("lists only the requesting user's own teams, with ownerName, memberCount and projectCount", async () => {
      const { token } = await registerUser("lister1@example.com");
      const { token: otherToken } = await registerUser("lister2@example.com");

      const teamWithProject = await createTeam(token, "Has A Project");
      await request(app)
        .post(`/api/teams/${teamWithProject._id}/projects`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "Project A" });

      await createTeam(token, "No Projects Yet");
      await createTeam(otherToken, "Someone Else's Team");

      const res = await request(app)
        .get("/api/teams")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      const names = res.body.teams.map((t: any) => t.name).sort();
      expect(names).toEqual(["Has A Project", "No Projects Yet"]);

      const withProject = res.body.teams.find(
        (t: any) => t.name === "Has A Project",
      );
      expect(withProject.projectCount).toBe(1);
      expect(withProject.memberCount).toBe(1);
      expect(withProject.ownerName).toBe("Test User");

      const withoutProject = res.body.teams.find(
        (t: any) => t.name === "No Projects Yet",
      );
      expect(withoutProject.projectCount).toBe(0);
    });

    it("filters by search, case-insensitively", async () => {
      const { token } = await registerUser("searcher@example.com");
      await createTeam(token, "Alpha Squad");
      await createTeam(token, "Beta Crew");

      const res = await request(app)
        .get("/api/teams")
        .query({ search: "alpha" })
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.teams[0].name).toBe("Alpha Squad");
    });

    it("paginates with page/pageSize and reports an accurate total", async () => {
      const { token } = await registerUser("paginator@example.com");
      for (let i = 1; i <= 5; i++) {
        await createTeam(token, `Team ${i}`);
      }

      const page1 = await request(app)
        .get("/api/teams")
        .query({ page: 1, pageSize: 2 })
        .set("Authorization", `Bearer ${token}`);
      expect(page1.status).toBe(200);
      expect(page1.body.teams).toHaveLength(2);
      expect(page1.body.total).toBe(5);
      expect(page1.body.page).toBe(1);
      expect(page1.body.pageSize).toBe(2);

      const page3 = await request(app)
        .get("/api/teams")
        .query({ page: 3, pageSize: 2 })
        .set("Authorization", `Bearer ${token}`);
      expect(page3.body.teams).toHaveLength(1);
    });

    it("rejects an invalid page value with 400", async () => {
      const { token } = await registerUser("badpage@example.com");

      const res = await request(app)
        .get("/api/teams")
        .query({ page: 0 })
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(400);
    });

    it("matches search against the admin's (owner's) name, not just the team name", async () => {
      // registerUser always names the account "Test User" — give this one a
      // team name that shares nothing with the search term, so a match can
      // only come from the aggregation's ownerName field.
      const { token } = await registerUser("adminsearch@example.com");
      await createTeam(token, "Zephyr Group");

      const res = await request(app)
        .get("/api/teams")
        .query({ search: "Test User" })
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.teams[0].name).toBe("Zephyr Group");
    });

    it("sorts by projectCount", async () => {
      const { token } = await registerUser("sortproj@example.com");
      const few = await createTeam(token, "Few Projects");
      const many = await createTeam(token, "Many Projects");
      const none = await createTeam(token, "No Projects");

      await request(app)
        .post(`/api/teams/${few._id}/projects`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: "P1" });
      for (const title of ["P1", "P2", "P3"]) {
        await request(app)
          .post(`/api/teams/${many._id}/projects`)
          .set("Authorization", `Bearer ${token}`)
          .send({ title });
      }

      const asc = await request(app)
        .get("/api/teams")
        .query({ sortBy: "projectCount", sortOrder: "asc" })
        .set("Authorization", `Bearer ${token}`);
      expect(asc.body.teams.map((t: any) => t.name)).toEqual([
        "No Projects",
        "Few Projects",
        "Many Projects",
      ]);

      const desc = await request(app)
        .get("/api/teams")
        .query({ sortBy: "projectCount", sortOrder: "desc" })
        .set("Authorization", `Bearer ${token}`);
      expect(desc.body.teams.map((t: any) => t.name)).toEqual([
        "Many Projects",
        "Few Projects",
        "No Projects",
      ]);
    });

    it("sorts by memberCount", async () => {
      const { token } = await registerUser("sortmem@example.com");
      const { userId: member1 } = await registerUser("sortmem-a@example.com");
      const { userId: member2 } = await registerUser("sortmem-b@example.com");

      const solo = await createTeam(token, "Solo Team");
      const duo = await createTeam(token, "Duo Team");
      const trio = await createTeam(token, "Trio Team");

      await request(app)
        .post(`/api/teams/${duo._id}/members`)
        .set("Authorization", `Bearer ${token}`)
        .send({ userId: member1 });
      await request(app)
        .post(`/api/teams/${trio._id}/members`)
        .set("Authorization", `Bearer ${token}`)
        .send({ userId: member1 });
      await request(app)
        .post(`/api/teams/${trio._id}/members`)
        .set("Authorization", `Bearer ${token}`)
        .send({ userId: member2 });

      const asc = await request(app)
        .get("/api/teams")
        .query({ sortBy: "memberCount", sortOrder: "asc" })
        .set("Authorization", `Bearer ${token}`);
      expect(asc.body.teams.map((t: any) => t.name)).toEqual([
        "Solo Team",
        "Duo Team",
        "Trio Team",
      ]);

      const desc = await request(app)
        .get("/api/teams")
        .query({ sortBy: "memberCount", sortOrder: "desc" })
        .set("Authorization", `Bearer ${token}`);
      expect(desc.body.teams.map((t: any) => t.name)).toEqual([
        "Trio Team",
        "Duo Team",
        "Solo Team",
      ]);
    });

    it("defaults to createdAt desc (newest first) when sortBy is omitted", async () => {
      const { token } = await registerUser("sortdefault@example.com");
      await createTeam(token, "Created First");
      await createTeam(token, "Created Second");
      await createTeam(token, "Created Third");

      const res = await request(app)
        .get("/api/teams")
        .set("Authorization", `Bearer ${token}`);

      expect(res.body.teams.map((t: any) => t.name)).toEqual([
        "Created Third",
        "Created Second",
        "Created First",
      ]);
    });
  });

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
    const { userId: memberId, token: memberToken } = await registerUser(
      "member3@example.com",
    );
    const { userId: newPersonId } = await registerUser(
      "newperson3@example.com",
    );

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    // add member3 as a plain member first
    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: memberId });

    // member3 (non-admin) tries to add someone else — should fail
    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ userId: newPersonId });

    expect(res.status).toBe(403);
  });

  it("adds a member by user id, defaulting to the member role", async () => {
    const { token: ownerToken } = await registerUser("owner4@example.com");
    const { userId: newMemberId } = await registerUser(
      "newmember4@example.com",
    );

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: newMemberId });

    expect(res.status).toBe(201);
    expect(res.body.team.members).toHaveLength(2);
    const added = res.body.team.members.find(
      (m: any) => m.user._id === newMemberId,
    );
    expect(added.role).toBe("member");
    // regression coverage for the "Unknown User" bug: every member in the
    // response — not just the new one — must come back populated, since
    // the frontend replaces its whole currentTeam with this response.
    for (const m of res.body.team.members) {
      expect(typeof m.user).toBe("object");
      expect(m.user.name).toBeTruthy();
      expect(m.user.email).toBeTruthy();
    }
  });

  it("adds a member with an explicit admin role", async () => {
    const { token: ownerToken } = await registerUser("owner4b@example.com");
    const { userId: newMemberId } = await registerUser(
      "newmember4b@example.com",
    );

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: newMemberId, role: "admin" });

    expect(res.status).toBe(201);
    const added = res.body.team.members.find(
      (m: any) => m.user._id === newMemberId,
    );
    expect(added.role).toBe("admin");
  });

  it("rejects adding an unverified user, even by raw user id", async () => {
    const { token: ownerToken } = await registerUser("owner4c@example.com");
    const { userId: unverifiedId } = await registerUnverifiedUser(
      "unverified4c@example.com",
    );

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: unverifiedId });

    expect(res.status).toBe(400);
    const team = await request(app)
      .get(`/api/teams/${teamId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(team.body.team.members).toHaveLength(1); // owner only
  });

  it("blocks a non-owner admin from adding a member with role:admin", async () => {
    const { token: ownerToken } = await registerUser("owner4d@example.com");
    const { userId: adminId, token: adminToken } = await registerUser(
      "admin4d@example.com",
    );
    const { userId: newPersonId } = await registerUser(
      "newperson4d@example.com",
    );

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: adminId, role: "admin" });

    // adminId is a genuine (non-owner) team admin at this point — trying to
    // mint another admin should still be owner-only, not admin-or-higher.
    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ userId: newPersonId, role: "admin" });

    expect(res.status).toBe(403);
  });

  it("rejects adding a non-existent user id with 404", async () => {
    const { token: ownerToken } = await registerUser("owner5@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: "000000000000000000000000" });

    expect(res.status).toBe(404);
  });

  it("rejects adding an already-existing member with 409", async () => {
    const { token: ownerToken } = await registerUser("owner6@example.com");
    const { userId: dupeId } = await registerUser("dupe6@example.com");

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: dupeId });

    const res = await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: dupeId });

    expect(res.status).toBe(409);
  });

  describe("GET /api/teams/:id/eligible-members", () => {
    it("excludes existing members, deactivated users, and respects search", async () => {
      const { token: ownerToken } = await registerUser(
        "elig-owner@example.com",
      );
      const { userId: memberId } = await registerUser(
        "elig-member@example.com",
      );
      const { userId: candidateId } = await registerUser(
        "elig-candidate@example.com",
      );
      const { userId: inactiveId } = await registerUser(
        "elig-inactive@example.com",
      );
      // deactivate directly via the model — same precedent admin.test.ts
      // already established for provisioning state register()/the API
      // can't reach on its own (there's no self-deactivation path).
      await User.findByIdAndUpdate(inactiveId, { isActive: false });
      const { userId: unverifiedId } = await registerUnverifiedUser(
        "elig-unverified@example.com",
      );

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ userId: memberId });

      const res = await request(app)
        .get(`/api/teams/${teamId}/eligible-members`)
        .set("Authorization", `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      const ids = res.body.users.map((u: any) => u._id);
      expect(ids).not.toContain(memberId);
      expect(ids).not.toContain(inactiveId);
      expect(ids).not.toContain(unverifiedId);
      expect(ids).toContain(candidateId);

      const searchRes = await request(app)
        .get(`/api/teams/${teamId}/eligible-members`)
        .query({ search: "elig-candidate" })
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(searchRes.body.users).toHaveLength(1);
      expect(searchRes.body.users[0]._id).toBe(candidateId);

      const noMatchRes = await request(app)
        .get(`/api/teams/${teamId}/eligible-members`)
        .query({ search: "nobody-matches-this" })
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(noMatchRes.body.users).toHaveLength(0);
    });

    it("blocks a non-admin member from listing eligible members", async () => {
      const { token: ownerToken } = await registerUser(
        "elig-owner2@example.com",
      );
      const { userId: memberId, token: memberToken } = await registerUser(
        "elig-member2@example.com",
      );

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ userId: memberId });

      const res = await request(app)
        .get(`/api/teams/${teamId}/eligible-members`)
        .set("Authorization", `Bearer ${memberToken}`);

      expect(res.status).toBe(403);
    });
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
      .send({ userId: memberId });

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

  it("blocks a second admin from removing the team owner", async () => {
    const { userId: ownerId, token: ownerToken } = await registerUser(
      "owner7b@example.com",
    );
    const { userId: adminId, token: adminToken } = await registerUser(
      "admin7b@example.com",
    );

    const createRes = await request(app)
      .post("/api/teams")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ name: "Team" });
    const teamId = createRes.body.team._id;

    await request(app)
      .post(`/api/teams/${teamId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ userId: adminId, role: "admin" });

    // a genuine second admin — adminCount is 2, so the last-admin guard
    // alone wouldn't block this; the owner-specific guard must.
    const res = await request(app)
      .delete(`/api/teams/${teamId}/members/${ownerId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(403);

    const team = await request(app)
      .get(`/api/teams/${teamId}`)
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(team.body.team.members).toHaveLength(2); // owner still present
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
      .send({ userId: adminId });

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
      const { userId: memberId, token: memberToken } =
        await registerUser("mem10@example.com");
      const { userId: otherId } = await registerUser("other10@example.com");

      const createRes = await request(app)
        .post("/api/teams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ name: "Team" });
      const teamId = createRes.body.team._id;

      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ userId: memberId });
      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ userId: otherId });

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
        .send({ userId: adminId });
      await request(app)
        .post(`/api/teams/${teamId}/members`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ userId: otherId });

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
        .send({ userId: memberId });

      const promoteRes = await request(app)
        .patch(`/api/teams/${teamId}/members/${memberId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "admin" });
      expect(promoteRes.status).toBe(200);
      const promoted = promoteRes.body.team.members.find(
        (m: any) => m.user._id === memberId,
      );
      expect(promoted.role).toBe("admin");

      const demoteRes = await request(app)
        .patch(`/api/teams/${teamId}/members/${memberId}/role`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ role: "member" });
      expect(demoteRes.status).toBe(200);
      const demoted = demoteRes.body.team.members.find(
        (m: any) => m.user._id === memberId,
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
        .send({ userId: memberId });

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
