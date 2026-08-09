import pino from "pino";

// pino-pretty is a devDependency — only load it when NODE_ENV is explicitly
// 'development', not "anything other than production". A prod deploy that
// forgets to set NODE_ENV would previously fall into the pretty-printer
// branch and crash at startup on the missing transport target; now it just
// falls back to plain JSON logs, which is safe everywhere.
export const logger = pino({
  level: process.env.NODE_ENV === "production" ? "info" : "debug",
  transport:
    process.env.NODE_ENV === "development"
      ? { target: "pino-pretty" }
      : undefined,
});
