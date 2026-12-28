import { z } from 'zod';

/** What a table row says beyond its key and value; one that does not read says nothing. */
const lineSchema = z
    .object({
        key: z.string().default('').catch(''),
        value: z.string().default('').catch(''),
        enabled: z.boolean().default(true).catch(true),
        description: z.string().default('').catch(''),
        meta: z.unknown().optional(),
        required: z.boolean().optional().catch(undefined),
        schema: z.string().default('').catch(''),
        kind: z.string().optional().catch(undefined),
        contentType: z.string().default('').catch(''),
        explode: z.boolean().optional().catch(undefined),
    })
    .catch({ key: '', value: '', enabled: true, description: '', schema: '', contentType: '' });

const linesSchema = z.array(lineSchema).default([]).catch([]);

export const text = z.string().default('').catch('');

/** What a request, or what an example changes of it, holds of what formats lose. */
export const partsSchema = z.object({
    query: linesSchema,
    headers: linesSchema,
    pathParams: linesSchema,
    body: z
        .object({ type: text, content: text, fields: linesSchema })
        .catch({ type: '', content: '', fields: [] }),
    auth: z.object({ type: text, in: text, prefix: text }).catch({ type: '', in: '', prefix: '' }),
    graphql: z.object({ operationName: text }).catch({ operationName: '' }),
    settings: z.record(z.string(), z.unknown()).catch({}),
});

export type Parts = z.output<typeof partsSchema>;

export const NO_PARTS: Parts = {
    query: [],
    headers: [],
    pathParams: [],
    body: { type: '', content: '', fields: [] },
    auth: { type: '', in: '', prefix: '' },
    graphql: { operationName: '' },
    settings: {},
};

export type Line = z.output<typeof lineSchema>;
