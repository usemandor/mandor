import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** How much of a value a script set the window sees. */
export const SCRIPT_PREVIEW_CHARS = 256;

/** A value a script set, as the window may see it: cut short, and redacted in main. */
export const scriptVariablePreviewSchema = z
    .object({ name: z.string(), preview: z.string().max(SCRIPT_PREVIEW_CHARS) })
    .strict();

/** Forgets what scripts set in a workspace of the origin open, in every environment. */
export const scriptsClearVariablesRequestSchema = z.object({ workspaceId: slugSchema }).strict();

export const scriptsReadVariablesRequestSchema = z.object({ workspaceId: slugSchema }).strict();

/** What scripts set in a workspace, by environment (`''` for none); one with nothing is left out. */
export const scriptsReadVariablesResultSchema = resultSchema(
    z.object({ environments: z.record(z.string(), z.array(scriptVariablePreviewSchema)) }).strict(),
);

/** Lets go of what a script set under one name, in one environment or in none. */
export const scriptsDropVariableRequestSchema = z
    .object({
        workspaceId: slugSchema,
        environmentId: slugSchema.nullable(),
        name: z.string().min(1),
    })
    .strict();

export type ScriptVariablePreview = z.infer<typeof scriptVariablePreviewSchema>;
export type ScriptsDropVariableRequest = z.infer<typeof scriptsDropVariableRequestSchema>;
