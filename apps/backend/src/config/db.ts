import mongoose from "mongoose";
import { logger } from "./logger.js";

export async function connectDB() {
  const uri = process.env.MONGO_URI as string;
  await mongoose.connect(uri);
  logger.info("MongoDB connected");
}
