import { z } from "zod";
import { msg } from "./validation.messages.js";

export const updateUserStatusSchema = z.object({
  isActive: z.boolean({
    message: msg.invalidEnum("isActive", "true or false"),
  }),
});
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
