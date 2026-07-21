import { z } from 'zod';

export const createProjectSchema = z.object({
  title: z.string().min(2).max(150),
  description: z.string().max(2000).optional(),
  team: z.string(), // ObjectId as string — Mongoose ref existence checked server-side, not here
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;