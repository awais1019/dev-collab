import rateLimit from "express-rate-limit";
import type { Request, Response, NextFunction } from "express";

// production stays strict (5/15min); non-production is far more generous
// so active development/demoing isn't constantly self-locked-out — the
// old single value was tuned for production traffic, not local iteration.
const MAX_ATTEMPTS = process.env.NODE_ENV === "production" ? 5 : 50;

function createLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: MAX_ATTEMPTS,
    message: { error: "Too many attempts, please try again later." },
    standardHeaders: true,
    legacyHeaders: false,
  });
}

// separate limiter instances (not one shared instance reused across
// routes) — previously register/login/resend-verification all counted
// against the exact same bucket, so a handful of failed login attempts
// could silently exhaust register's budget too (and vice versa). Each
// endpoint guards a different abuse pattern (login brute-force vs
// registration spam vs verification-email spam) and should be limited
// independently.
const loginLimiter = createLimiter();
const registerLimiter = createLimiter();
const resendVerificationLimiter = createLimiter();
// verify-email, refresh and logout previously had no rate limiter at all
// (unlike every sibling auth endpoint) — /refresh in particular mints
// access tokens off an unindexed collection-scan lookup, making it the
// cheapest DoS target in the API.
const verifyEmailLimiter = createLimiter();
const refreshLimiter = createLimiter();
const logoutLimiter = createLimiter();

function wrap(limiter: ReturnType<typeof createLimiter>) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (process.env.NODE_ENV === "test") {
      return next(); // skip rate limiting entirely during automated tests
    }
    return limiter(req, res, next);
  };
}

export const loginRateLimiter = wrap(loginLimiter);
export const registerRateLimiter = wrap(registerLimiter);
export const resendVerificationRateLimiter = wrap(resendVerificationLimiter);
export const verifyEmailRateLimiter = wrap(verifyEmailLimiter);
export const refreshRateLimiter = wrap(refreshLimiter);
export const logoutRateLimiter = wrap(logoutLimiter);
