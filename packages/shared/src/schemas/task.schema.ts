import { z } from "zod";

// `project` is intentionally NOT here — it comes from the :projectId route param,
// never from client-submitted body (had zero consumers repo-wide before this change).
export const createTaskSchema = z.object({
  title: z.string().min(2).max(150),
  description: z.string().max(5000).optional(),
  assignees: z.array(z.string()).optional(),
  priority: z.number().int().min(1).max(5).optional(),
  dueDate: z.coerce.date().optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  title: z.string().min(2).max(150).optional(),
  description: z.string().max(5000).optional(),
  priority: z.number().int().min(1).max(5).optional(),
  dueDate: z.coerce.date().optional(),
});
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const updateTaskStatusSchema = z.object({
  status: z.enum(["todo", "in-progress", "done"]),
});
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;

export const updateTaskAssigneesSchema = z.object({
  assignees: z.array(z.string()),
});
export type UpdateTaskAssigneesInput = z.infer<
  typeof updateTaskAssigneesSchema
>;
