import crypto from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import * as authService from "../services/auth.service.js";
import { oauth2Client } from "../config/googleOAuth.js";
import {
  REFRESH_COOKIE_MAX_AGE_MS,
  REFRESH_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_BYTES,
  OAUTH_STATE_COOKIE_MAX_AGE_MS,
} from "../utils/constants.js";
import { AppError } from "../utils/AppError.js";
import { logger } from "../config/logger.js";

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

// Set CROSS_SITE_COOKIES=true when the frontend and backend are deployed on
// different domains (e.g. frontend on Vercel, backend on Render) — in that
// topology the refresh cookie must be sameSite:"none" (+ secure:true is
// mandatory alongside "none") or the browser never sends it on the refresh
// XHR, silently logging every user out on token expiry. Leave unset (or
// false) when both are served from the same origin/reverse proxy, where
// "strict" is the tighter, correct choice and was already in use.
const isCrossSiteDeploy = process.env.CROSS_SITE_COOKIES === "true";

// state cookie needs sameSite:"lax" unconditionally (not the refresh
// cookie's prod "strict") — Google's redirect back to our callback is a
// top-level cross-site GET navigation, which a "strict" cookie would not
// be sent on, breaking the flow even in production.
const oauthStateCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: OAUTH_STATE_COOKIE_MAX_AGE_MS,
};

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" || isCrossSiteDeploy,
  sameSite: (isCrossSiteDeploy
    ? "none"
    : process.env.NODE_ENV === "production"
      ? "strict"
      : "lax") as "strict" | "lax" | "none",
  maxAge: REFRESH_COOKIE_MAX_AGE_MS,
};

// res.clearCookie must NOT be passed maxAge: Express 4's clearCookie merges
// `options` after its own `expires: new Date(1)`, and res.cookie then
// recomputes `expires` from maxAge if present — so passing the full
// cookieOptions/oauthStateCookieOptions objects to clearCookie rewrites the
// cookie to an empty value with a FRESH maxAge-length lifetime instead of
// actually deleting it (also emits an Express deprecation warning on every
// call). path/sameSite/secure must still match the original res.cookie call
// or the browser won't recognize it as the same cookie to clear.
function withoutMaxAge<T extends { maxAge: number }>(
  options: T,
): Omit<T, "maxAge"> {
  const { maxAge: _maxAge, ...rest } = options;
  return rest;
}
const clearCookieOptions = withoutMaxAge(cookieOptions);
const clearOauthStateCookieOptions = withoutMaxAge(oauthStateCookieOptions);

export async function register(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // no tokens/cookie here anymore — the account can't log in until the
    // email is verified
    const result = await authService.register(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function verifyEmail(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // auto-login on success — same cookie + response shape as login()
    const { user, accessToken, rawRefreshToken } =
      await authService.verifyEmail(req.body.token);
    res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, cookieOptions);
    res.status(200).json({ user, accessToken });
  } catch (err) {
    next(err);
  }
}

export async function resendVerification(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    await authService.resendVerification(req.body.email);
    // same generic response whether or not the email exists/is already
    // verified — don't leak account existence
    res.status(200).json({
      message:
        "If that email exists and is unverified, a new verification link has been sent.",
    });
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

export function googleAuthRedirect(req: Request, res: Response) {
  const state = crypto.randomBytes(OAUTH_STATE_BYTES).toString("hex");
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, oauthStateCookieOptions);

  const url = oauth2Client.generateAuthUrl({
    access_type: "online",
    scope: ["openid", "email", "profile"],
    state,
  });
  res.redirect(url);
}

export async function googleAuthCallback(req: Request, res: Response) {
  // deliberate exception to "throw AppError, never raw res.json()" — this
  // is the first browser-redirect endpoint in an otherwise all-JSON API.
  // A JSON error response would just render as raw text mid-navigation, so
  // errors here redirect with an ?error= query param instead of throwing.
  try {
    const { state, code } = req.query as { state?: string; code?: string };
    const cookieState = req.cookies?.[OAUTH_STATE_COOKIE_NAME];
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, clearOauthStateCookieOptions);

    if (!state || !cookieState || state !== cookieState) {
      return res.redirect(`${FRONTEND_URL}/login?error=oauth_state_mismatch`);
    }
    if (!code) {
      return res.redirect(`${FRONTEND_URL}/login?error=oauth_failed`);
    }

    const { rawRefreshToken } = await authService.googleAuthCallback(code);
    res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, cookieOptions);
    res.redirect(`${FRONTEND_URL}/oauth/callback`);
  } catch (err) {
    logger.warn({ err }, "Google OAuth callback failed");
    res.redirect(`${FRONTEND_URL}/login?error=oauth_failed`);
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
    res.clearCookie(REFRESH_COOKIE_NAME, clearCookieOptions);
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
