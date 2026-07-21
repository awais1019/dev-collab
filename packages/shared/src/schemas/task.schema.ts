import { z } from 'zod';

export const createTaskSchema = z.object({
  title: z.string().min(2).max(150),
  description: z.string().max(5000).optional(),
  project: z.string(),
  assignees: z.array(z.string()).optional(),
  priority: z.number().int().min(1).max(5).optional(),
  dueDate: z.coerce.date().optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskStatusSchema = z.object({
  status: z.enum(['todo', 'in-progress', 'done']),
});
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;