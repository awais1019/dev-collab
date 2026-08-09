import request from "supertest";
import app from "../src/app.js";
import { User } from "../src/models/user.model.js";
import { transporter } from "../src/config/mailer.js";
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
  (transporter.sendMail as any).mockClear();
});

const validUser = {
  name: "Test User",
  email: "test@example.com",
  password: "password123",
};

// extracts the raw 64-hex-char verification token from the most recent
// sendVerificationEmail call's emailed link, rather than reading it off
// the DB (which only ever stores the SHA-256 hash)
function extractTokenFromLastEmail(): string {
  const calls = (transporter.sendMail as any).mock.calls;
  const lastCall = calls[calls.length - 1][0];
  const match = /token=([a-f0-9]{64})/.exec(lastCall.text);
  if (!match) throw new Error("No verification token found in sent email");
  return match[1];
}

async function registerAndVerify(email: string, password = "password123") {
  await request(app)
    .post("/api/auth/register")
    .send({ name: "Test User", email, password });
  const token = extractTokenFromLastEmail();
  await request(app).post("/api/auth/verify-email").send({ token });
}

describe("POST /api/auth/register", () => {
  it("registers with valid data, sends a verification email, and issues no tokens", async () => {
    const res = await request(app).post("/api/auth/register").send(validUser);
    expect(res.status).toBe(201);
    expect(res.body.email).toBe(validUser.email);
    expect(res.body.accessToken).toBeUndefined();
    expect(res.body.user).toBeUndefined();
    expect(res.headers["set-cookie"]).toBeUndefined();
    expect(transporter.sendMail).toHaveBeenCalledTimes(1);

    const user = await User.findOne({ email: validUser.email });
    expect(user!.isEmailVerified).toBe(false);
  });

  it("rejects duplicate email with 409 once the existing account is verified", async () => {
    await registerAndVerify(validUser.email, validUser.password);
    const res = await request(app).post("/api/auth/register").send(validUser);
    expect(res.status).toBe(409);
  });

  it("resends a verification link instead of erroring for a duplicate of an unverified account", async () => {
    await request(app).post("/api/auth/register").send(validUser);
    const res = await request(app).post("/api/auth/register").send(validUser);
    expect(res.status).toBe(201);
    expect(transporter.sendMail).toHaveBeenCalledTimes(2);

    const token = extractTokenFromLastEmail();
    const verifyRes = await request(app)
      .post("/api/auth/verify-email")
      .send({ token });
    expect(verifyRes.status).toBe(200);
  });

  it("rejects invalid data (short password) with 400", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...validUser, password: "short" });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/verify-email", () => {
  it("verifies a valid token and auto-logs in (issues tokens directly)", async () => {
    await request(app).post("/api/auth/register").send(validUser);
    const token = extractTokenFromLastEmail();

    const res = await request(app)
      .post("/api/auth/verify-email")
      .send({ token });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.email).toBe(validUser.email);
    expect(res.headers["set-cookie"]).toBeDefined();

    const user = await User.findOne({ email: validUser.email });
    expect(user!.isEmailVerified).toBe(true);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.accessToken).toBeDefined();
  });

  it("rejects an invalid token with 400", async () => {
    const res = await request(app)
      .post("/api/auth/verify-email")
      .send({ token: "a".repeat(64) });
    expect(res.status).toBe(400);
  });

  it("rejects an expired token with 400", async () => {
    await request(app).post("/api/auth/register").send(validUser);
    const token = extractTokenFromLastEmail();
    await User.updateOne(
      { email: validUser.email },
      { emailVerifyExpiry: new Date(Date.now() - 1000) },
    );

    const res = await request(app)
      .post("/api/auth/verify-email")
      .send({ token });
    expect(res.status).toBe(400);
  });

  it("rejects reusing an already-consumed token (single-use)", async () => {
    await request(app).post("/api/auth/register").send(validUser);
    const token = extractTokenFromLastEmail();
    await request(app).post("/api/auth/verify-email").send({ token });

    const res = await request(app)
      .post("/api/auth/verify-email")
      .send({ token });
    expect(res.status).toBe(400);
  });
});

describe("POST /api/auth/resend-verification", () => {
  it("rotates the token and invalidates the old one", async () => {
    await request(app).post("/api/auth/register").send(validUser);
    const oldToken = extractTokenFromLastEmail();

    const res = await request(app)
      .post("/api/auth/resend-verification")
      .send({ email: validUser.email });
    expect(res.status).toBe(200);
    expect(transporter.sendMail).toHaveBeenCalledTimes(2);

    const newToken = extractTokenFromLastEmail();
    expect(newToken).not.toBe(oldToken);

    const oldRes = await request(app)
      .post("/api/auth/verify-email")
      .send({ token: oldToken });
    expect(oldRes.status).toBe(400);

    const newRes = await request(app)
      .post("/api/auth/verify-email")
      .send({ token: newToken });
    expect(newRes.status).toBe(200);
  });

  it("returns the same generic message for a nonexistent email, no error", async () => {
    const res = await request(app)
      .post("/api/auth/resend-verification")
      .send({ email: "nobody@example.com" });
    expect(res.status).toBe(200);
    expect(transporter.sendMail).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/login", () => {
  it("blocks login for an unverified account with a distinct 403 message", async () => {
    await request(app).post("/api/auth/register").send(validUser);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Please verify your email before logging in");
  });

  it("logs in with correct credentials once verified", async () => {
    await registerAndVerify(validUser.email, validUser.password);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.headers["set-cookie"]).toBeDefined();
  });

  it("rejects wrong password with generic 401 message", async () => {
    await registerAndVerify(validUser.email, validUser.password);

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: validUser.email, password: "wrongpassword" });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Invalid credentials");
  });
});

describe("GET /api/auth/me", () => {
  it("rejects request with no token", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("returns current user with a valid token", async () => {
    await registerAndVerify(validUser.email, validUser.password);
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    const token = loginRes.body.accessToken;

    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(validUser.email);
  });

  it("rejects a token for an unverified account, even though it's structurally valid", async () => {
    await request(app).post("/api/auth/register").send(validUser);
    // login() would never issue a token for this account — the whole
    // point of this test is the defense-in-depth backstop for a token
    // minted some other way (or a race with a since-flipped
    // isEmailVerified), so sign one directly rather than going through
    // the register/login flow.
    const user = await User.findOne({ email: validUser.email });
    const token = signAccessToken({
      userId: user!._id.toString(),
      role: user!.role,
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
  });
});

describe("POST /api/auth/refresh + logout", () => {
  it("issues a new access token with a valid refresh cookie", async () => {
    await registerAndVerify(validUser.email, validUser.password);
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    const cookie = loginRes.headers["set-cookie"];

    const res = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeDefined();
  });

  it("rejects refresh after logout (revoked token)", async () => {
    await registerAndVerify(validUser.email, validUser.password);
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: validUser.email, password: validUser.password });
    const cookie = loginRes.headers["set-cookie"];

    await request(app).post("/api/auth/logout").set("Cookie", cookie);
    const res = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookie);
    expect(res.status).toBe(401);
  });
});
