import { z } from 'zod';

const methodSchema = z
    .object({
        /** `package.Service/Method`, as a request keeps it. */
        path: z.string(),
        name: z.string(),
        kind: z.enum(['unary', 'server', 'client', 'bidi']),
        comment: z.string().nullable(),
        /** The full name of the message it takes, its key in the definitions. */
        input: z.string(),
        /** A message to start from, as text. */
        example: z.string(),
    })
    .strict();

const serviceSchema = z
    .object({ name: z.string(), comment: z.string().nullable(), methods: z.array(methodSchema) })
    .strict();

/**
 * What the window needs of a contract to pick a method and write its message. The contract itself
 * stays in main.
 */
export const grpcContractSummarySchema = z
    .object({
        services: z.array(serviceSchema),
        /** The JSON Schema `$defs` of the messages the methods take, as text. */
        definitions: z.string(),
        /** Services the server listed and did not describe. */
        missing: z.array(z.string()),
    })
    .strict();

export type GrpcContractSummary = z.infer<typeof grpcContractSummarySchema>;
export type GrpcServiceView = z.infer<typeof serviceSchema>;
export type GrpcMethodView = z.infer<typeof methodSchema>;
