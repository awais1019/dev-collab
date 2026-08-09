import type { ErrorRequestHandler } from "express";
import { logger } from "../config/logger.js";
export class AppError extends Error {
  statusCode: number;
  isOperational: boolean;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // distinguishes expected errors from bugs/crashes
    Error.captureStackTrace(this, this.constructor);
  }
}

// Narrow, well-known error shapes that shouldn't fall through to a bare 500.
// None of these leak any more detail than an AppError normally would —
// still just a short, developer-authored-shaped message and a status code.
function mapKnownError(
  err: unknown,
): { statusCode: number; message: string } | null {
  if (!err || typeof err !== "object") return null;
  const e = err as {
    name?: string;
    code?: number;
    type?: string;
    status?: number;
  };

  // Malformed ObjectId reaching Mongoose (e.g. GET /api/teams/notanid) —
  // was a 500, should be a client error.
  if (e.name === "CastError") {
    return { statusCode: 400, message: "Invalid identifier" };
  }
  // Schema validation failing outside a Zod-validated request body — e.g.
  // googleAuthCallback's User.create() bypasses the validate() middleware
  // entirely, so a Google display name over the model's maxlength throws
  // this instead of a Zod error.
  if (e.name === "ValidationError") {
    return { statusCode: 400, message: "Invalid data" };
  }
  // Unique-index violation — reachable via a genuine TOCTOU race between
  // the pre-check and the insert (e.g. two concurrent registrations of the
  // same email), not just a Zod-catchable case.
  if (e.code === 11000) {
    return { statusCode: 409, message: "Resource already exists" };
  }
  // express.json()'s body-parser throws a SyntaxError with a numeric
  // status/statusCode for a malformed JSON body — honour it instead of
  // treating it as an unexpected 500.
  if (err instanceof SyntaxError && e.type === "entity.parse.failed") {
    return { statusCode: 400, message: "Malformed request body" };
  }
  return null;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  const known = mapKnownError(err);
  if (known) {
    res.status(known.statusCode).json({ error: known.message });
    return;
  }
  logger.error({ err, path: req.path }, "Unexpected error");
  res.status(500).json({ error: "Something went wrong" });
};
