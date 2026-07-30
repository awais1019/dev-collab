import { z } from "zod";

export const createProjectSchema = z.object({
  title: z.string().min(2).max(150),
  description: z.string().max(2000).optional(),
});
export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  title: z.string().min(2).max(150).optional(),
  description: z.string().max(2000).optional(),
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
