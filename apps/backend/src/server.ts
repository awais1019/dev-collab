import "dotenv/config";
import app from "./app.js";
import { connectDB } from "./config/db.js";
import { logger } from "./config/logger.js";

const PORT = process.env.PORT || 4000;

// Fail fast on boot rather than 500ing on the first request that needs
// these. JWT_SECRET in particular used to be silently `undefined` and only
// throw deep inside jwt.sign() on the first login attempt.
const REQUIRED_ENV_VARS = ["JWT_SECRET", "MONGO_URI"];
const missing = REQUIRED_ENV_VARS.filter((name) => !process.env[name]);
if (missing.length > 0) {
  logger.error(
    { missing },
    `Missing required environment variable(s): ${missing.join(", ")}`,
  );
  process.exit(1);
}
// REDIS_URL unset doesn't fail fast — ioredis silently falls back to
// 127.0.0.1:6379, which makes a misconfigured deploy look like "Redis is
// down" (swallowed by enqueueNotification's try/catch) rather than
// "Redis is misconfigured". Not worth crashing the whole API over, since
// notifications are already designed to degrade gracefully — just warn.
if (!process.env.REDIS_URL) {
  logger.warn(
    "REDIS_URL not set — defaulting to 127.0.0.1:6379. Notifications will silently fail to enqueue if that is wrong.",
  );
}

process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "Unhandled promise rejection");
});
process.on("uncaughtException", (err) => {
  logger.error({ err }, "Uncaught exception");
  process.exit(1);
});

connectDB()
  .then(() => {
    const server = app.listen(PORT, () =>
      logger.info(`Backend running on :${PORT}`),
    );

    // Graceful shutdown for a clean container stop/restart — let in-flight
    // requests finish instead of dropping connections mid-response.
    process.on("SIGTERM", () => {
      logger.info("SIGTERM received, shutting down gracefully");
      server.close(() => process.exit(0));
    });
  })
  .catch((err) => {
    logger.error({ err }, "Failed to connect to DB");
    process.exit(1);
  });
