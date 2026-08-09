import { z } from "zod";
import { msg } from "./validation.messages.js";

// reused across create/update below
const taskTitleSchema = z
  .string()
  .min(2, msg.minLength("Task title", 2))
  .max(150, msg.maxLength("Task title", 150));

const taskDescriptionSchema = z
  .string()
  .max(5000, msg.maxLength("Description", 5000));

const taskPrioritySchema = z
  .number()
  .int()
  .min(1, msg.range("Priority", 1, 5))
  .max(5, msg.range("Priority", 1, 5));

// `project` is intentionally NOT here — it comes from the :projectId route param,
// never from client-submitted body (had zero consumers repo-wide before this change).
export const createTaskSchema = z.object({
  title: taskTitleSchema,
  description: taskDescriptionSchema.optional(),
  assignees: z.array(z.string()).optional(),
  priority: taskPrioritySchema.optional(),
  dueDate: z.coerce.date().optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  title: taskTitleSchema.optional(),
  description: taskDescriptionSchema.optional(),
  priority: taskPrioritySchema.optional(),
  dueDate: z.coerce.date().optional(),
});
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const updateTaskStatusSchema = z.object({
  status: z.enum(["todo", "in-progress", "done"], {
    message: msg.invalidEnum("Status", "todo, in-progress, or done"),
  }),
});
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;

export const updateTaskAssigneesSchema = z.object({
  assignees: z.array(z.string()),
});
export type UpdateTaskAssigneesInput = z.infer<
  typeof updateTaskAssigneesSchema
>;

// query-string validation for GET /api/projects/:projectId/tasks —
// page/pageSize arrive as strings, hence z.coerce. Same small-bounded-list
// reasoning as Teams/Projects: page/pageSize, not cursor pagination (that's
// reserved for feed-style lists — Comments/Notifications/Activity).
export const listTasksQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  sortBy: z
    .enum(["title", "priority", "dueDate", "createdAt"])
    .optional()
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  status: z.enum(["todo", "in-progress", "done"]).optional(),
});
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
