import { Redis } from "ioredis";
import { logger } from "./logger.js";

// Shared connection factory for BullMQ's Queue (API process) and Worker
// (worker.ts process) — each process calls this separately, never a
// connection shared across processes.
export function createRedisConnection() {
  const connection = new Redis(process.env.REDIS_URL as string, {
    maxRetriesPerRequest: null, // required by BullMQ
    // bounded reconnect attempts: if Redis is genuinely down, give up after a
    // few tries instead of retrying forever in the background — that forever-
    // retry is what would actually hang enqueue calls (and keep a process,
    // including a Jest run, alive) even though enqueueNotification() itself
    // always catches and swallows the eventual rejection.
    retryStrategy(times) {
      if (times > 3) return null;
      return Math.min(times * 200, 2000);
    },
  });

  // Without this listener, an unhandled ioredis 'error' event crashes the
  // whole Node process (not just the failing request/job) — this is what
  // actually protects the API from a Redis outage, not just the try/catch
  // around individual enqueue calls.
  connection.on("error", (err: Error) => {
    logger.warn({ err }, "Redis connection error");
  });

  return connection;
}
