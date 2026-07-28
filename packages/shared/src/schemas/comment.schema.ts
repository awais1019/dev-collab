import { z } from "zod";

// `task` is intentionally NOT here — it comes from the :taskId route param,
// never from client-submitted body (had zero consumers repo-wide before this
// change, same situation as createTaskSchema's `project` field on Day 8).
export const createCommentSchema = z.object({
  body: z.string().min(1).max(3000),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
