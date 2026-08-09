// Reusable message builders so every schema file phrases its user-facing
// errors the same way instead of hand-writing near-identical strings. Not
// every message fits one of these shapes (e.g. a security-conscious message
// that deliberately doesn't expose an internal length, or an action-oriented
// prompt like "Select a member to add") — those stay as plain literals at
// their call site rather than being forced through a builder here.
export const msg = {
  required: (field: string) => `${field} cannot be empty`,
  minLength: (field: string, n: number) =>
    `${field} must be at least ${n} characters`,
  maxLength: (field: string, n: number) =>
    `${field} must be under ${n} characters`,
  exactLength: (field: string, n: number) =>
    `${field} must be exactly ${n} characters`,
  invalidEmail: () => "Please enter a valid email address",
  invalidEnum: (field: string, allowed: string) =>
    `${field} must be ${allowed}`,
  range: (field: string, min: number, max: number) =>
    `${field} must be between ${min} and ${max}`,
};
