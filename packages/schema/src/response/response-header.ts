import { z } from 'zod';

export const responseHeaderRowSchema = z.object({
    name: z.string(),
    value: z.string().default(''),
    description: z.string().optional(),
    /** The JSON Schema of the value, as text. */
    schema: z.string().optional(),
});

/** A header as an earlier release wrote it: its name and its value, and no more. */
const pairSchema = z.tuple([z.string(), z.string()]);

/** What a file may write of one, either form as it stands: for whoever only checks. */
export const writtenResponseHeaderSchema = z.union([responseHeaderRowSchema, pairSchema]);

/** A header an example expects. Both forms are read; the row is the one written. */
export const responseHeaderSchema = z.union([
    responseHeaderRowSchema,
    pairSchema.transform(([name, value]) => ({ name, value })),
]);

export type ResponseHeader = z.output<typeof responseHeaderRowSchema>;
