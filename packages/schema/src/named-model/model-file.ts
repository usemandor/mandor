import { z } from 'zod';

import { itemOriginSchema } from '../collection/item-origin-schema.js';

/** The file at the top of the models that keeps the order of their top level. */
export const MODELS_ORDER_FILE = 'models.yaml';

const contentSchema = z.object({
    description: z.string().optional(),
    /** The JSON Schema, as the JSON text its person wrote, comments included. */
    schema: z.string().default(''),
    /** The import that wrote the model, by which the next one finds it, as with an item. */
    origin: itemOriginSchema.optional(),
});

/** What the file of a model holds; its name is the name of the file, never a key inside. */
export type ModelContent = z.infer<typeof contentSchema>;

/** A file that says nothing is a model not written yet. */
export function parseModelFile(input: unknown): ModelContent {
    return contentSchema.parse(input ?? {});
}
