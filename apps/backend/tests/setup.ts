import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import "dotenv/config";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { closeNotificationQueue } from "../src/jobs/queues/notification.queue.js";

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
