import { z } from "zod";

export const createTeamSchema = z.object({
  name: z.string().min(2).max(100),
});
export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = z.object({
  name: z.string().min(2).max(100),
});
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;

export const addMemberSchema = z.object({
  email: z.string().email(),
});
export type AddMemberInput = z.infer<typeof addMemberSchema>;

export const updateMemberRoleSchema = z.object({
  role: z.enum(["admin", "member"]),
});
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
