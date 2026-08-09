import { jest } from "@jest/globals";
import request from "supertest";
import bcrypt from "bcrypt";
import app from "../src/app.js";
import { User } from "../src/models/user.model.js";
import { oauth2Client } from "../src/config/googleOAuth.js";
import { BCRYPT_COST } from "../src/utils/constants.js";
import { connectTestDB, disconnectTestDB, clearTestDB } from "./setup.js";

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

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

function mockGoogleProfile(profile: {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
  emailVerified?: boolean;
}) {
  (jest.spyOn(oauth2Client, "getToken") as any).mockResolvedValue({
    tokens: { id_token: "fake-id-token" },
  });
  (jest.spyOn(oauth2Client, "verifyIdToken") as any).mockResolvedValue({
    getPayload: () => ({
      sub: profile.sub,
      email: profile.email,
      name: profile.name ?? "Google User",
      picture: profile.picture ?? "https://example.com/pic.png",
      email_verified: profile.emailVerified ?? true,
    }),
  });
}

async function getStateCookie() {
  const res = await request(app).get("/api/auth/google");
  expect(res.status).toBe(302);
  const cookies = res.headers["set-cookie"] as unknown as string[];
  const stateCookie = cookies.find((c) => c.startsWith("oauth_state="));
  const state = stateCookie!.split(";")[0].split("=")[1];
  return { cookie: cookies, state };
}

describe("Google OAuth", () => {
  it("redirects to Google's consent screen with a state cookie", async () => {
    const res = await request(app).get("/api/auth/google");
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain("accounts.google.com");
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects a state mismatch — no user created", async () => {
    const { cookie } = await getStateCookie();

    const res = await request(app)
      .get("/api/auth/google/callback")
      .query({ state: "wrong-state", code: "irrelevant" })
      .set("Cookie", cookie);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(
      `${FRONTEND_URL}/login?error=oauth_state_mismatch`,
    );
    expect(await User.countDocuments()).toBe(0);
  });

  it("creates a new user for a brand-new Google identity", async () => {
    mockGoogleProfile({
      sub: "google-sub-new",
      email: "newgoogle@example.com",
    });
    const { cookie, state } = await getStateCookie();

    const res = await request(app)
      .get("/api/auth/google/callback")
      .query({ state, code: "fake-code" })
      .set("Cookie", cookie);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`${FRONTEND_URL}/oauth/callback`);
    expect(res.headers["set-cookie"]).toBeDefined();

    const user = await User.findOne({ email: "newgoogle@example.com" }).select(
      "+passwordHash",
    );
    expect(user).not.toBeNull();
    expect(user!.googleId).toBe("google-sub-new");
    expect(user!.isEmailVerified).toBe(true);
    expect(user!.passwordHash).toBeUndefined();
    expect(user!.role).toBe("user");
  });

  it("logs in an existing googleId user without creating a duplicate", async () => {
    mockGoogleProfile({
      sub: "google-sub-existing",
      email: "existing@example.com",
    });
    const first = await getStateCookie();
    await request(app)
      .get("/api/auth/google/callback")
      .query({ state: first.state, code: "fake-code-1" })
      .set("Cookie", first.cookie);

    mockGoogleProfile({
      sub: "google-sub-existing",
      email: "existing@example.com",
    });
    const second = await getStateCookie();
    const res = await request(app)
      .get("/api/auth/google/callback")
      .query({ state: second.state, code: "fake-code-2" })
      .set("Cookie", second.cookie);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(`${FRONTEND_URL}/oauth/callback`);
    const count = await User.countDocuments({
      googleId: "google-sub-existing",
    });
    expect(count).toBe(1);
  });

  it("auto-links an existing password account with the same email", async () => {
    const passwordHash = await bcrypt.hash("password123", BCRYPT_COST);
    await User.create({
      name: "Existing User",
      email: "linkme@example.com",
      passwordHash,
      role: "user",
      isEmailVerified: true,
    });

    mockGoogleProfile({ sub: "google-sub-link", email: "linkme@example.com" });
    const { cookie, state } = await getStateCookie();

    const res = await request(app)
      .get("/api/auth/google/callback")
      .query({ state, code: "fake-code" })
      .set("Cookie", cookie);

    expect(res.status).toBe(302);
    expect(await User.countDocuments({ email: "linkme@example.com" })).toBe(1);

    const user = await User.findOne({ email: "linkme@example.com" }).select(
      "+passwordHash",
    );
    expect(user!.googleId).toBe("google-sub-link");
    expect(user!.passwordHash).toBeDefined(); // original password account untouched
  });

  it("rejects auto-link when Google reports the email as unverified — no account takeover", async () => {
    const passwordHash = await bcrypt.hash("password123", BCRYPT_COST);
    await User.create({
      name: "Existing User",
      email: "unverifiedlink@example.com",
      passwordHash,
      role: "user",
      isEmailVerified: true,
    });

    mockGoogleProfile({
      sub: "google-sub-unverified",
      email: "unverifiedlink@example.com",
      emailVerified: false,
    });
    const { cookie, state } = await getStateCookie();

    const res = await request(app)
      .get("/api/auth/google/callback")
      .query({ state, code: "fake-code" })
      .set("Cookie", cookie);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe(
      `${FRONTEND_URL}/login?error=oauth_failed`,
    );

    const user = await User.findOne({ email: "unverifiedlink@example.com" });
    expect(user!.googleId).toBeUndefined(); // not linked
  });

  it("rejects a password-login attempt on a Google-only account with a distinct message", async () => {
    mockGoogleProfile({
      sub: "google-sub-only",
      email: "googleonly@example.com",
    });
    const { cookie, state } = await getStateCookie();
    await request(app)
      .get("/api/auth/google/callback")
      .query({ state, code: "fake-code" })
      .set("Cookie", cookie);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "googleonly@example.com", password: "whatever123" });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(
      "This account uses Google Sign-In. Please log in with Google.",
    );
  });
});
