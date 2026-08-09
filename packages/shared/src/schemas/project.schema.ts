import { z } from "zod";
import { msg } from "./validation.messages.js";

// reused by both create and update below (update just makes it optional)
const projectTitleSchema = z
  .string()
  .min(2, msg.minLength("Project title", 2))
  .max(150, msg.maxLength("Project title", 150));

const projectDescriptionSchema = z
  .string()
  .max(2000, msg.maxLength("Description", 2000));

export const createProjectSchema = z.object({
  title: projectTitleSchema,
  description: projectDescriptionSchema.optional(),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  title: projectTitleSchema.optional(),
  description: projectDescriptionSchema.optional(),
});
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

// query-string validation — page/pageSize/includeArchived arrive as
// strings, hence z.coerce for the numbers. includeArchived deliberately
// is NOT z.coerce.boolean(): that coerces ANY non-empty string (including
// the literal "false") to true, which would make the toggle un-disable-
// able. An explicit string enum + transform avoids that trap. Small,
// bounded per-team list, same reasoning as Teams' listTeamsQuerySchema —
// page/pageSize, not cursor pagination.
export const listProjectsQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  sortBy: z
    .enum(["title", "createdAt", "taskCount"])
    .optional()
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  includeArchived: z
    .enum(["true", "false"])
    .optional()
    .default("false")
    .transform((v) => v === "true"),
});
export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;
