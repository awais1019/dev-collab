import express from "express";
import path from "node:path";
import cors from "cors";
import helmet from "helmet";
import mongoSanitize from "express-mongo-sanitize";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.js";
import { errorHandler } from "./utils/AppError.js";
import { pinoHttp } from "pino-http";
import { logger } from "./config/logger.js";
import teamRoutes from "./routes/team.routes.js";
import { teamProjectsRouter, projectsRouter } from "./routes/project.routes.js";
import { projectTasksRouter, tasksRouter } from "./routes/task.routes.js";
import { taskCommentsRouter, commentsRouter } from "./routes/comment.routes.js";
import { notificationsRouter } from "./routes/notification.routes.js";
import { teamAnalyticsRouter } from "./routes/analytics.routes.js";
import { adminRouter } from "./routes/admin.routes.js";

const app = express();

// Required behind any reverse proxy (every PaaS deploy target) — without
// this, express-rate-limit keys every request off the proxy's IP instead of
// the real client's, collapsing all users into one shared bucket on
// /login etc. Trusting one hop is the standard single-proxy setting.
app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    // FRONTEND_URL is already used for OAuth redirects and email links
    // (auth.controller.ts, email.service.ts) — reused here instead of the
    // previous hardcoded localhost origin, which blocked every real
    // browser request once deployed.
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    credentials: true,
  }),
);
app.use(
  pinoHttp({
    logger,
    serializers: {
      req: (req) => ({ method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
  }),
);
app.use(express.json());
app.use(cookieParser());
app.use(mongoSanitize());

// public avatar images — helmet's default Cross-Origin-Resource-Policy is
// 'same-origin', which would silently block the frontend (a different
// origin, :5173) from loading these <img> tags. Scoped just to this static
// mount, not weakened globally, so every JSON API response keeps the
// stricter default.
app.use(
  "/uploads/avatars",
  (_req, res, next) => {
    res.set("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  },
  express.static(path.join(process.cwd(), "uploads", "avatars")),
);

app.use("/api/auth", authRoutes);
app.use("/api/teams", teamRoutes);

app.use("/api/teams/:teamId/projects", teamProjectsRouter);
app.use("/api/teams/:teamId/analytics", teamAnalyticsRouter);
app.use("/api/projects/:projectId/tasks", projectTasksRouter);
app.use("/api/projects", projectsRouter);
app.use("/api/tasks/:taskId/comments", taskCommentsRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/comments", commentsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/admin", adminRouter);
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});
// unmatched API paths would otherwise fall through to Express's default
// HTML "Cannot GET /x" body — every other response in this API is JSON.
app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});
app.use(errorHandler);

export default app;
