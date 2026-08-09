import { z } from "zod";
import { msg } from "./validation.messages.js";

// reused wherever an email field appears across this file's schemas.
// trim/lowercase happen BEFORE the length/format checks (not after) so
// that whitespace from autofill/copy-paste doesn't cause a false 400, and
// the normalized value is what actually reaches User.findOne({email}) —
// Mongoose's schema-level lowercase/trim only applies on write, never to
// query filters, so without this a differently-cased but otherwise-correct
// email would silently fail to match and produce a false 401.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, msg.required("Email"))
  .email(msg.invalidEmail());

const nameSchema = z
  .string()
  .min(2, msg.minLength("Name", 2))
  .max(50, msg.maxLength("Name", 50));

const passwordSchema = z
  .string()
  .min(8, msg.minLength("Password", 8))
  .max(72, msg.maxLength("Password", 72));

export const createUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  // presence only, not passwordSchema's creation-time strength rules —
  // login must never reject based on password composition, only whether
  // one was typed at all
  password: z.string().min(1, msg.required("Password")),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const verifyEmailSchema = z.object({
  token: z.string().length(64, "Invalid verification link"),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const resendVerificationSchema = z.object({
  email: emailSchema,
});
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
