import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import { AppError } from "../utils/AppError.js";

// target defaults to 'body' so every existing validate(schema) call site
// (every mutating route) is unaffected — 'query' is for GET list endpoints
// with search/pagination params (e.g. GET /api/teams), the first of this
// codebase's routes to need query-string validation rather than body.
export function validate(schema: ZodType, target: "body" | "query" = "body") {
  return (req: Request, _res: Response, next: NextFunction) => {
    const data = target === "query" ? req.query : req.body;
    const result = schema.safeParse(data);
    if (!result.success) {
      const message = result.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join(", ");
      return next(new AppError(message, 400));
    }
    if (target === "query") {
      // Express's req.query type (qs.ParsedQs) doesn't accommodate a
      // Zod-coerced object (e.g. page: number) — the cast is safe since
      // downstream code only ever reads req.query through this same
      // schema's inferred type, never Express's raw ParsedQs shape.
      req.query = result.data as typeof req.query;
    } else {
      req.body = result.data;
    }
    next();
  };
}
