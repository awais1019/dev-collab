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
} from "@dev-collab/shared";
import {
  BCRYPT_COST,
  REFRESH_TOKEN_BYTES,
  REFRESH_TOKEN_TTL_MS,
} from "../utils/constants.js";
import { logger } from "../config/logger.js";

function hashRefreshToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

async function issueTokens(userId: string, role: "user" | "admin") {
  const accessToken = signAccessToken({ userId, role });

  const rawRefreshToken = crypto
    .randomBytes(REFRESH_TOKEN_BYTES)
    .toString("hex");
  const tokenHash = hashRefreshToken(rawRefreshToken);

  await RefreshToken.create({
    user: userId,
    tokenHash,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });

  return { accessToken, rawRefreshToken };
}

export async function register(input: CreateUserInput) {
  const existing = await User.findOne({ email: input.email });
  if (existing) {
    throw new AppError("Email already in use", 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  const user = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: "user",
  });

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

export async function login(input: LoginInput) {
  const user = await User.findOne({ email: input.email }).select(
    "+passwordHash",
  );

  if (!user) {
    throw new AppError("Invalid credentials", 401);
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    throw new AppError("Invalid credentials", 401);
  }

  if (!user.isActive) {
    throw new AppError("Invalid credentials", 401); // same generic message — don't leak account state either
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

export async function refresh(rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) {
    throw new AppError("No refresh token provided", 401);
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored || stored.revoked || stored.expiresAt < new Date()) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  // rotation: revoke the old one, issue a fresh pair
  stored.revoked = true;
  await stored.save();

  const user = await User.findById(stored.user);
  if (!user || !user.isActive) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  const { accessToken, rawRefreshToken: newRawRefreshToken } =
    await issueTokens(user._id.toString(), user.role);

  return { accessToken, newRawRefreshToken };
}

export async function logout(rawRefreshToken: string | undefined) {
  if (!rawRefreshToken) return; // nothing to do, treat as already logged out

  const tokenHash = hashRefreshToken(rawRefreshToken);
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
