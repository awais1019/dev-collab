import type { Request, Response, NextFunction } from "express";
import { AppError } from "../utils/AppError.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { User } from "../models/user.model.js";

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;
  // require the Bearer scheme explicitly — previously only index [1] was
  // read, so "Basic <valid jwt>" or any other scheme word was accepted.
  const [scheme, token] = authHeader?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    return next(new AppError("No token provided", 401));
  }

  try {
    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.userId).select(
      "isActive role isEmailVerified",
    );
    if (!user || !user.isActive) {
      return next(new AppError("Account is inactive or does not exist", 401));
    }

    // defense in depth: every token-minting path (login/verifyEmail/Google)
    // already implies a verified email, so this shouldn't currently be
    // reachable in normal use — but nothing else re-checks verification on
    // an already-issued token, so this is the backstop against a stale or
    // future-minted one outrunning the gate login() enforces.
    if (!user.isEmailVerified) {
      return next(new AppError("Please verify your email to continue", 403));
    }

    // role comes from this live DB read, not the JWT payload — the JWT's
    // role can be up to 15 minutes stale (e.g. a just-demoted admin), even
    // though isActive is already correctly checked live above.
    req.user = { userId: decoded.userId, role: user.role };
    next();
  } catch (err) {
    next(new AppError("Invalid or expired token", 401));
  }
}
