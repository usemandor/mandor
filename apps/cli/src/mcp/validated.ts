import { z } from 'zod';

import { issuesTold } from './told-issues.js';

/**
 * What an agent sent, checked by the schema the app checks its files with. Every reason is told
 * with the field it is about, and `rule` after them when a field alone does not say what it must
 * be: the agent fixes what it sent, and nothing was written meanwhile.
 */
export function validated<T>(schema: z.ZodType<T>, input: unknown, what: string, rule = ''): T {
    const result = schema.safeParse(input);
    const after = rule === '' ? '' : `\n${rule}`;

    if (!result.success) {
        const told = z.prettifyError({ issues: issuesTold(result.error.issues) });

        throw new Error(`The ${what} is not valid:\n${told}${after}`);
    }

    return result.data;
}
