import { agentAuthConfigSchema } from '@mandor/schema';
import { z } from 'zod';

import { LINES } from './line-schema.js';
import { DESCRIPTION, UPDATE_TARGET } from './request-fields.js';
import { REQUEST_SCRIPTS } from './script-schemas.js';

/** A variable of a collection or folder: it travels with the file, so it is never a secret. */
const VARIABLE = z.strictObject({
    name: z.string(),
    value: z.string(),
    enabled: z.boolean().default(true),
    secret: z
        .boolean()
        .default(false)
        .describe('A secret goes in an environment: true is refused here.'),
});

/** What update_folder takes: every setting of a collection or folder, each one optional. */
export const UPDATE_FOLDER_INPUT = z.strictObject({
    ...UPDATE_TARGET,
    expectedHash: z.string().describe('The hash get_folder or the last write answered.'),
    name: z.string().optional(),
    description: DESCRIPTION,
    variables: z
        .array(VARIABLE)
        .nullable()
        .optional()
        .describe('The whole list, for everything below. null takes them away.'),
    auth: agentAuthConfigSchema
        .nullable()
        .optional()
        .describe('Everything below inherits it. Request only. null takes it away.'),
    headers: LINES.unwrap()
        .nullable()
        .optional()
        .describe('Sent by every request below. Request only. The whole list; null takes it away.'),
    scripts: REQUEST_SCRIPTS.nullable()
        .optional()
        .describe(
            'Run for every request below. Request only. null takes them away. Mandor runs a script only once the person approves it.',
        ),
});
