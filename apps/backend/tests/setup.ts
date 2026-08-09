import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import "dotenv/config";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { jest } from "@jest/globals";
import { closeNotificationQueue } from "../src/jobs/queues/notification.queue.js";
import { transporter } from "../src/config/mailer.js";

// Centralized here (rather than per test file, unlike notificationQueue.add's
// per-file spying) because register() — and therefore email-sending — is
// triggered by nearly every test file's registerUser() helper, not just 1-2
// files. Every test file already imports connectTestDB from this module, so
// this one spy covers all of them without real SMTP calls ever going out.
//
// Re-applied in a beforeEach (not just once at module load) because several
// test files call jest.restoreAllMocks() in their own afterEach (for their
// notificationQueue.add spies) — that restores EVERY active spy, including
// this one, which would otherwise silently fall through to a real SMTP call
// against Gmail on the second test in those files.
beforeEach(() => {
  jest.spyOn(transporter, "sendMail").mockResolvedValue({} as any);
});

let replset: MongoMemoryReplSet;

export async function connectTestDB() {
  replset = await MongoMemoryReplSet.create({
    replSet: { count: 1 }, // single-node replica set — enough to support transactions
  });
  const uri = replset.getUri();
  await mongoose.connect(uri);
}

export async function disconnectTestDB() {
  await mongoose.disconnect();
  await replset.stop();
  // every test file imports app.js, which transitively imports
  // notification.queue.ts — that module opens a real (background-retrying)
  // Redis connection on import. Closing it here, in the one teardown every
  // test file already calls, keeps Jest from hanging on an open handle
  // instead of needing this in each test file individually.
  await closeNotificationQueue();
}

export async function clearTestDB() {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
}
