import { z } from 'zod';

export const createTaskSchema = z.object({
  title: z.string().min(1),
  projectId: z.string(),
  priority: z.number().min(1).max(5).optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;