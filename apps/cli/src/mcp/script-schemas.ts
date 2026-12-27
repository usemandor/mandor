import { requestScriptsSchema, type connectionScriptsSchema } from '@mandor/schema';
import { z } from 'zod';

/** A script as an agent sends it: a misspelt key would leave it off, or on. */
const ENTRY = requestScriptsSchema.shape.onResponse.unwrap().strict().optional();

/** The scripts of a request as an agent sends them: only the moments this version runs. */
export const REQUEST_SCRIPTS = z.strictObject({
    onBeforeRequest: ENTRY,
    onResponse: ENTRY,
} satisfies Record<keyof typeof requestScriptsSchema.shape, typeof ENTRY>);

/** The scripts of a connection as an agent sends them. */
export const CONNECTION_SCRIPTS = z.strictObject({
    onBeforeConnect: ENTRY,
    onConnect: ENTRY,
    onMessage: ENTRY,
} satisfies Record<keyof typeof connectionScriptsSchema.shape, typeof ENTRY>);
