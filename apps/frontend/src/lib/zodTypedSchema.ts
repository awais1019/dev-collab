import type { z, ZodType } from "zod";
import type { TypedSchema } from "vee-validate";

// @vee-validate/zod's toTypedSchema() is built and typed against Zod v3
// internals (its own bundled `ZodObject`/`_def.typeName` checks) and pulls
// in a separate zod@3.x install as its own peer dependency — incompatible
// with this repo's Zod v4 schemas at the type level, and it isn't worth
// depending on a second zod major version just for this. `cast`/`describe`
// on VeeValidate's TypedSchema are both optional, so all that's actually
// needed for per-field errors is `parse`, backed directly by our own Zod
// v4 schema's `safeParseAsync`. Generic over the schema itself (not just
// its input shape) so `z.infer<TSchema>` resolves to the concrete field
// shape (e.g. `{email: string; password: string}`) instead of widening to
// the `Record<string, unknown>` constraint.
export function toZodTypedSchema<TSchema extends ZodType>(
  schema: TSchema,
): TypedSchema<z.infer<TSchema>, z.infer<TSchema>> {
  return {
    __type: "VVTypedSchema",
    async parse(values) {
      const result = await schema.safeParseAsync(values);
      if (result.success) {
        return { value: result.data, errors: [] };
      }

      const errors = new Map<string, string[]>();
      for (const issue of result.error.issues) {
        const path = issue.path.join(".");
        if (!errors.has(path)) {
          errors.set(path, []);
        }
        errors.get(path)!.push(issue.message);
      }

      return {
        errors: Array.from(errors, ([path, messages]) => ({
          path,
          errors: messages,
        })),
      };
    },
  };
}
