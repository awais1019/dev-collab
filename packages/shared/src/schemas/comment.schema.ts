import { z } from 'zod';

export const createCommentSchema = z.object({
  task: z.string(),
  body: z.string().min(1).max(3000),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;