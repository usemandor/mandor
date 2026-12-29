import { z } from 'zod';

import { AUTH } from './auth-input.js';
import { NEW_RESPONSES } from './example-inputs.js';
import { toolArguments } from './input-schema.js';
import { LINES, LINES_OUTLINE } from './line-schema.js';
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

/** Every setting of a collection or folder, each one optional. */
export const FOLDER_SETTINGS = {
    description: DESCRIPTION,
    variables: z
        .array(VARIABLE)
        .nullable()
        .optional()
        .describe('The whole list, for everything below. null takes them away.'),
    auth: AUTH.nullable()
        .optional()
        .describe('Everything below inherits it. Request only. null takes it away.'),
    headers: LINES.unwrap()
        .nullable()
        .optional()
        .describe(
            `Sent by every request below. Request only. null takes it away. ${LINES_OUTLINE}`,
        ),
    scripts: REQUEST_SCRIPTS.nullable()
        .optional()
        .describe(
            'Run for every request below. Request only. null takes them away. Mandor runs a script only once the person approves it.',
        ),
    responses: NEW_RESPONSES,
};

/** What update_folder takes: the folder, the hash of its read and what changes. */
export const UPDATE_FOLDER_INPUT = toolArguments({
    ...UPDATE_TARGET,
    id: z.string().describe('The id of the collection or folder, as list_items gives it.'),
    expectedHash: z.string().describe('The hash get_folder or the last write answered.'),
    name: z.string().optional(),
    ...FOLDER_SETTINGS,
});

/** The settings as a tool hands them over, once checked. */
export type FolderSettingsSent = z.infer<z.ZodObject<typeof FOLDER_SETTINGS>>;
