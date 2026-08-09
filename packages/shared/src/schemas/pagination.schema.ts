import { z } from "zod";

// Shared cursor-pagination query shape for every cursor-paginated list
// endpoint (Comments, Notifications, Activity, Admin users/teams) — all
// five previously read `req.query.limit` as a raw, unvalidated
// `Number(...)`, so `?limit=abc` produced `NaN` (a truthy string survives
// the `? Number(x) : undefined` check, so the service's own default
// parameter never kicks in) and reached `.limit(NaN)` downstream. Bounded
// the same way each service already clamps its own default
// (`DEFAULT_LIMIT = 20`, `MAX_LIMIT = 50`) — this only rejects the
// malformed input before it gets that far.
export const cursorQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
export type CursorQueryInput = z.infer<typeof cursorQuerySchema>;
