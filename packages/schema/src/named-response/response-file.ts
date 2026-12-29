import { z } from 'zod';

import { itemOriginSchema } from '../collection/item-origin-schema.js';
import { responseHead } from '../response/response-head.js';

export const responseContentSchema = z.object({
    status: responseHead.status.default('200'),
    contentType: responseHead.contentType.default(''),
    body: responseHead.body.default(''),
    description: responseHead.description,
    responseDescription: responseHead.responseDescription,
    headers: responseHead.headers,
    cookies: responseHead.cookies,
    /** The JSON Schema of the answer, as text. */
    schema: z.string().optional(),
    /** The import that wrote the response, by which the next one finds it, as with a model. */
    origin: itemOriginSchema.optional(),
});

/** What the file of a shared response holds: an answer; its name is the name of the file. */
export type ResponseContent = z.infer<typeof responseContentSchema>;

/** A file that says nothing is a response not written yet. */
export function parseResponseFile(input: unknown): ResponseContent {
    return responseContentSchema.parse(input ?? {});
}
