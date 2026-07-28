import "dotenv/config";
import { connectDB } from "./config/db.js";
import { createNotificationWorker } from "./jobs/processors/notification.processor.js";
import { logger } from "./config/logger.js";

// separate process entry point (sibling to server.ts) — workers need their
// own Mongo connection, mirroring how server.ts calls connectDB() before
// app.listen(). Run alongside the API server via `pnpm dev:worker`.
connectDB()
  .then(() => {
    createNotificationWorker();
    logger.info("Notification worker running");
  })
  .catch((err) => {
    logger.error({ err }, "Worker failed to connect to DB");
    process.exit(1);
  });
