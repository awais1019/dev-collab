import { Queue } from "bullmq";
import { createRedisConnection } from "../../config/redis.js";
import { logger } from "../../config/logger.js";

export type TNotificationJobName = "task_assigned" | "new_comment";

// kept so it can be disconnected explicitly — BullMQ does NOT close a
// connection you pass in yourself when you call queue.close(); it only
// closes connections it creates internally. Whoever owns the connection
// (this module) is responsible for tearing it down too.
const connection = createRedisConnection();

export const notificationQueue = new Queue("notifications", { connection });

// Single place implementing "enqueue failures must never break the
// request": wraps .add() in try/catch, logs a warning, swallows. Call
// sites just `await enqueueNotification(...)` with no try/catch of their own.
export async function enqueueNotification(
  name: TNotificationJobName,
  data: Record<string, unknown>,
): Promise<void> {
  try {
    await notificationQueue.add(name, data);
  } catch (err) {
    logger.warn({ err, jobName: name }, "Failed to enqueue notification job");
  }
}

// used by tests/setup.ts's teardown — see the comment on `connection` above
export async function closeNotificationQueue(): Promise<void> {
  await notificationQueue.close();
  connection.disconnect();
}
