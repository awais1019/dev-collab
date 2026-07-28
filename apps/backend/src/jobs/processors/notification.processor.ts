import { Worker } from "bullmq";
import { createRedisConnection } from "../../config/redis.js";
import { Notification } from "../../models/notification.model.js";
import { logger } from "../../config/logger.js";

// One generic handler for every notification job name — job.name becomes
// Notification.type directly, and the rest of job.data becomes the payload
// (minus recipientId, which becomes Notification.recipient). Both
// 'task_assigned' and 'new_comment' jobs reduce the same way, so there's
// no need for a switch statement per job type.
export function createNotificationWorker() {
  const worker = new Worker(
    "notifications",
    async (job) => {
      const { recipientId, ...payload } = job.data as {
        recipientId: string;
      } & Record<string, unknown>;
      await Notification.create({
        recipient: recipientId,
        type: job.name,
        payload,
      });
    },
    { connection: createRedisConnection() },
  );

  worker.on("failed", (job, err) => {
    logger.warn(
      { err, jobId: job?.id, jobName: job?.name },
      "Notification job failed",
    );
  });

  return worker;
}
