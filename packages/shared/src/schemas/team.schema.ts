import { z } from "zod";
import { msg } from "./validation.messages.js";

// reused by both create and update below — was duplicated identically
const teamNameSchema = z
  .string()
  .min(2, msg.minLength("Team name", 2))
  .max(100, msg.maxLength("Team name", 100));

export const createTeamSchema = z.object({
  name: teamNameSchema,
});
export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = z.object({
  name: teamNameSchema,
});
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;

// picks a candidate by id (from the eligible-members list, not a typed
// email) and an optional role, defaulting to member.
export const addMemberSchema = z.object({
  userId: z.string().min(1, "Select a member to add"),
  role: z
    .enum(["admin", "member"], {
      message: msg.invalidEnum("Role", "admin or member"),
    })
    .optional()
    .default("member"),
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const updateMemberRoleSchema = z.object({
  role: z.enum(["admin", "member"], {
    message: msg.invalidEnum("Role", "admin or member"),
  }),
});
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;

// query-string validation — page/pageSize arrive as strings, hence
// z.coerce. Teams is a small, bounded-per-user list (skip/limit, not
// cursor pagination like Comments/Notifications/Activity).
export const listTeamsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(20),
  sortBy: z
    .enum(["name", "createdAt", "projectCount", "memberCount"])
    .optional()
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
});
export type ListTeamsQuery = z.infer<typeof listTeamsQuerySchema>;

export const eligibleMembersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});
export type EligibleMembersQuery = z.infer<typeof eligibleMembersQuerySchema>;
