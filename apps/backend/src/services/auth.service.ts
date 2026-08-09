import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcrypt";
import { User } from "../models/user.model.js";
import { RefreshToken } from "../models/refreshToken.model.js";
import { AppError } from "../utils/AppError.js";
import { signAccessToken } from "../utils/jwt.js";
import type {
  CreateUserInput,
  LoginInput,
  TAuthUser,
  TRegisterResponse,
} from "@dev-collab/shared";
import {
  BCRYPT_COST,
  REFRESH_TOKEN_BYTES,
  REFRESH_TOKEN_TTL_MS,
  EMAIL_VERIFY_TOKEN_BYTES,
  EMAIL_VERIFY_TOKEN_TTL_MS,
} from "../utils/constants.js";
import { logger } from "../config/logger.js";
import { sendVerificationEmail } from "./email.service.js";
import { oauth2Client } from "../config/googleOAuth.js";

// generic SHA-256 hex hash — used both for refresh tokens and email
// verification tokens, same "store only the hash, never the raw value"
// pattern for both.
function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

async function issueTokens(userId: string, role: "user" | "admin") {
  const accessToken = signAccessToken({ userId, role });

  const rawRefreshToken = crypto
    .randomBytes(REFRESH_TOKEN_BYTES)
    .toString("hex");
  const tokenHash = sha256Hex(rawRefreshToken);

  await RefreshToken.create({
    user: userId,
    tokenHash,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });

  return { accessToken, rawRefreshToken };
}

export async function register(
  input: CreateUserInput,
): Promise<TRegisterResponse> {
  const existing = await User.findOne({ email: input.email });
  if (existing) {
    if (existing.isEmailVerified) {
      throw new AppError("Email already in use", 409);
    }

    // an account exists but was never verified — resend rather than block,
    // so someone who abandoned registration isn't stuck with a dead end
    const rawVerifyToken = crypto
      .randomBytes(EMAIL_VERIFY_TOKEN_BYTES)
      .toString("hex");
    existing.emailVerifyToken = sha256Hex(rawVerifyToken);
    existing.emailVerifyExpiry = new Date(
      Date.now() + EMAIL_VERIFY_TOKEN_TTL_MS,
    );
    await existing.save();
    await sendVerificationEmail(existing.email, rawVerifyToken);

    // identical message to the new-account path below — a distinct
    // message here would leak that an unverified account already exists
    // for this email, which is exactly the account-existence disclosure
    // login()/resendVerification() are careful to avoid.
    return {
      message:
        "Registration successful. Please check your email to verify your account.",
      email: existing.email,
    };
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  const rawVerifyToken = crypto
    .randomBytes(EMAIL_VERIFY_TOKEN_BYTES)
    .toString("hex");

  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: "user",
    isEmailVerified: false,
    emailVerifyToken: sha256Hex(rawVerifyToken),
    emailVerifyExpiry: new Date(Date.now() + EMAIL_VERIFY_TOKEN_TTL_MS),
  });

  // no tokens issued here — the account can't log in until the email is
  // verified, see login()'s isEmailVerified check below
  await sendVerificationEmail(user.email, rawVerifyToken);

  return {
    message:
      "Registration successful. Please check your email to verify your account.",
    email: user.email,
  };
}

export async function login(input: LoginInput) {
  const user = await User.findOne({ email: input.email }).select(
    "+passwordHash",
  );

  if (!user) {
    throw new AppError("Invalid credentials", 401);
  }

  // deliberately specific, not the generic "Invalid credentials" message —
  // approved as an exception to the account-existence-safe convention: it
  // only ever fires for an email that IS registered (as Google-only), and
  // steering the user to the right sign-in method beats a dead end. Must
  // come before bcrypt.compare — passwordHash is undefined here otherwise.
  if (!user.passwordHash) {
    throw new AppError(
      "This account uses Google Sign-In. Please log in with Google.",
      400,
    );
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    throw new AppError("Invalid credentials", 401);
  }

  if (!user.isActive) {
    throw new AppError("Invalid credentials", 401); // same generic message — don't leak account state either
  }

  // safe to be specific here — the caller already proved they know the
  // correct password, so this doesn't add a new way to probe whether an
  // email is registered
  if (!user.isEmailVerified) {
    throw new AppError("Please verify your email before logging in", 403);
  }

  const { accessToken, rawRefreshToken } = await issueTokens(
    user._id.toString(),
    user.role,
  );

  const publicUser: TAuthUser = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
  };

  return { user: publicUser, accessToken, rawRefreshToken };
}

export async function verifyEmail(rawToken: string) {
  const tokenHash = sha256Hex(rawToken);
  const user = await User.findOne({ emailVerifyToken: tokenHash }).select(
    "+emailVerifyToken +emailVerifyExpiry",
  );

  if (!user || !user.emailVerifyExpiry || user.emailVerifyExpiry < new Date()) {
    throw new AppError("Invalid or expired verification token", 400);
  }

  user.isEmailVerified = true;
  user.emailVerifyToken = undefined;
  user.emailVerifyExpiry = undefined;
  await user.save();

  // auto-login straight after verifying — same issueTokens flow as login(),
  // so the frontend can go directly to the dashboard instead of bouncing
  // the user back to a login form right after they just proved their email
  const { accessToken, rawRefreshToken } = await issueTokens(
    user._id.toString(),
    user.role,
  );

  const publicUser: TAuthUser = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
  };

  return { user: publicUser, accessToken, rawRefreshToken };
}

export async function googleAuthCallback(code: string) {
  const { tokens } = await oauth2Client.getToken(code);
  const ticket = await oauth2Client.verifyIdToken({
    idToken: tokens.id_token!,
    audience: process.env.GOOGLE_CLIENT_ID,
  });
  const payload = ticket.getPayload();
  if (!payload?.email) {
    throw new AppError("Google account has no accessible email", 400);
  }
  // the auto-link path below (existing password account, same email)
  // is only safe because "Google has already verified this email" — but
  // nothing was actually checking that claim. An identity whose email
  // Google itself hasn't verified must not be allowed to attach to (or
  // silently flip isEmailVerified on) an existing account.
  if (!payload.email_verified) {
    throw new AppError("Google account email is not verified", 400);
  }

  const googleId = payload.sub;
  const { name, picture } = payload;
  // normalize — this doesn't go through emailSchema (it's a Google-supplied
  // value, not client-submitted), and User.findOne does a literal string
  // match (Mongoose's schema-level lowercase/trim only applies on write)
  const email = payload.email.trim().toLowerCase();

  let user = await User.findOne({ googleId });

  if (!user) {
    // no account linked to this Google identity yet — check for an
    // existing password account with the same (Google-verified) email
    user = await User.findOne({ email });
    if (user) {
      // auto-link: Google has already verified this email, so attaching
      // the Google identity to the existing account is safe — decided
      // explicitly with the user rather than erroring, since blocking
      // would just strand someone who forgot which method they signed
      // up with
      user.googleId = googleId;
      user.isEmailVerified = true;
      await user.save();
    } else {
      user = await User.create({
        name: name || email.split("@")[0],
        email,
        googleId,
        role: "user", // never trust anything client/OAuth-supplied for role
        isEmailVerified: true,
        avatarUrl: picture,
      });
    }
  }

  if (!user.isActive) {
    throw new AppError("Invalid credentials", 401); // same generic message as normal login's inactive-account case
  }

  const { accessToken, rawRefreshToken } = await issueTokens(
    user._id.toString(),
    user.role,
  );

  const publicUser: TAuthUser = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
  };

  return { user: publicUser, accessToken, rawRefreshToken };
}

export async function resendVerification(email: string): Promise<void> {
  const user = await User.findOne({ email });
  // silently no-op for a nonexistent or already-verified account — the
  // controller always returns the same generic message either way, same
  // account-existence-safe philosophy as login()'s generic 401
  if (!user || user.isEmailVerified) {
    return;
  }

  const rawVerifyToken = crypto
    .randomBytes(EMAIL_VERIFY_TOKEN_BYTES)
    .toString("hex");
  user.emailVerifyToken = sha256Hex(rawVerifyToken);
  user.emailVerifyExpiry = new Date(Date.now() + EMAIL_VERIFY_TOKEN_TTL_MS);
  await user.save();

  await sendVerificationEmail(user.email, rawVerifyToken);
}

export async function refresh(rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) {
    throw new AppError("No refresh token provided", 401);
  }

  const tokenHash = sha256Hex(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored || stored.revoked || stored.expiresAt < new Date()) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  // rotation: revoke the old one, issue a fresh pair
  stored.revoked = true;
  await stored.save();

  const user = await User.findById(stored.user);
  if (!user || !user.isActive || !user.isEmailVerified) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  const { accessToken, rawRefreshToken: newRawRefreshToken } =
    await issueTokens(user._id.toString(), user.role);

  return { accessToken, newRawRefreshToken };
}

export async function logout(rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) return; // nothing to do, treat as already logged out

  const tokenHash = sha256Hex(rawRefreshToken);
  await RefreshToken.updateOne({ tokenHash }, { revoked: true });
}

export async function updateAvatar(
  userId: string,
  avatarUrl: string,
): Promise<TAuthUser> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }

  if (user.avatarUrl) {
    // best-effort cleanup of the old file — a missing file (already deleted,
    // manually removed, etc.) shouldn't block updating to the new one
    const oldPath = path.join(
      process.cwd(),
      "uploads",
      "avatars",
      path.basename(user.avatarUrl),
    );
    fs.unlink(oldPath, (err) => {
      if (err && err.code !== "ENOENT") {
        logger.warn({ err, oldPath }, "Failed to delete old avatar file");
      }
    });
  }

  user.avatarUrl = avatarUrl;
  await user.save();

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
  };
}

export async function getCurrentUser(userId: string): Promise<TAuthUser> {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError("User not found", 404);
  }
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
  };
}
