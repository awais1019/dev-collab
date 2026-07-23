import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import 'dotenv/config';
import { MongoMemoryReplSet } from 'mongodb-memory-server';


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
}

export async function clearTestDB() {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
}