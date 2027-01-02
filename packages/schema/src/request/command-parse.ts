import { z } from 'zod';

import { grpcBlockSchema } from '../grpc/grpc-block.js';
import { curlNoticeSchema } from './curl-notice.js';
import { curlParseSchema } from './curl-parse.js';
import { requestLineSchema } from './request-item-schema.js';

/** What a grpcurl command says of a request: where its server is, its metadata and its call. */
const grpcurlRequestSchema = z
    .object({
        url: z.string().min(1),
        headers: z.array(requestLineSchema),
        /** Only present when the command turns the check of the certificate off. */
        settings: z.object({ validateTls: z.boolean().optional() }).strict(),
        grpc: grpcBlockSchema.strict(),
    })
    .strict();

const grpcurlParseSchema = z
    .object({
        kind: z.literal('grpc'),
        request: grpcurlRequestSchema,
        notices: z.array(curlNoticeSchema),
    })
    .strict();

/** A pasted command read: a curl, a grpcurl, or why neither can fill a request. */
export const commandParseSchema = z.discriminatedUnion('kind', [
    ...curlParseSchema.options,
    grpcurlParseSchema,
]);

export type GrpcurlRequest = z.infer<typeof grpcurlRequestSchema>;
export type CommandParse = z.infer<typeof commandParseSchema>;
