import type { Request, Response, NextFunction } from "express";
import * as authService from "../services/auth.service.js";
import {
  REFRESH_COOKIE_MAX_AGE_MS,
  REFRESH_COOKIE_NAME,
} from "../utils/constants.js";
import { AppError } from "../utils/AppError.js";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: (process.env.NODE_ENV === "production" ? "strict" : "lax") as
    "strict" | "lax",
  maxAge: REFRESH_COOKIE_MAX_AGE_MS,
};

export async function register(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { user, accessToken, rawRefreshToken } = await authService.register(
      req.body,
    );
    res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, cookieOptions);
    res.status(201).json({ user, accessToken });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { user, accessToken, rawRefreshToken } = await authService.login(
      req.body,
    );
    res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, cookieOptions);
    res.status(200).json({ user, accessToken });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const { accessToken, newRawRefreshToken } =
      await authService.refresh(rawRefreshToken);
    res.cookie(REFRESH_COOKIE_NAME, newRawRefreshToken, cookieOptions);
    res.status(200).json({ accessToken });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logout(rawRefreshToken);
    res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await authService.getCurrentUser(req.user!.userId);
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function updateAvatar(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.file) {
      throw new AppError("No file uploaded", 400);
    }
    const avatarUrl = `/uploads/avatars/${req.file.filename}`;
    const user = await authService.updateAvatar(req.user!.userId, avatarUrl);
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}
