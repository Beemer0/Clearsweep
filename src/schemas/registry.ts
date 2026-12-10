import { z } from "zod";
import { BodyTypeSchema } from "./enum-schemas";
import { SchemaVersionSchema, ShortTextSchema, SlugSchema } from "./primitives";

/**
 * Names and default body type only: no years, generations, powertrains or trims.
 * Search aliases live in content/aliases.json.
 */
export const RegistryModelSchema = z.strictObject({
  id: SlugSchema,
  name: ShortTextSchema,
  bodyType: BodyTypeSchema,
});
export type RegistryModel = z.infer<typeof RegistryModelSchema>;

/** A make may list no models yet: search then says so and offers the body-type guides. */
export const RegistryMakeSchema = z.strictObject({
  id: SlugSchema,
  name: ShortTextSchema,
  models: z.array(RegistryModelSchema),
});
export type RegistryMake = z.infer<typeof RegistryMakeSchema>;

export const RegistrySchema = z.strictObject({
  schemaVersion: SchemaVersionSchema,
  makes: z.array(RegistryMakeSchema).min(1),
});
export type Registry = z.infer<typeof RegistrySchema>;
