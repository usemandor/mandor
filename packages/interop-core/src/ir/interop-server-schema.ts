import { z } from 'zod';

import type { InteropServer, InteropServerVariable } from './interop-document.js';

const line = z.string().regex(/\S/);

const interopServerVariableSchema = z
    .object({
        default: z.string(),
        enum: z.array(z.string()).optional(),
        description: z.string().optional(),
    })
    .strict() satisfies z.ZodType<InteropServerVariable>;

export const interopServerSchema = z
    .object({
        name: line,
        description: z.string().optional(),
        url: line,
        protocol: line,
        security: z.array(line),
        variables: z.record(z.string(), interopServerVariableSchema),
        extras: z.record(z.string(), z.unknown()),
    })
    .strict() satisfies z.ZodType<InteropServer>;
