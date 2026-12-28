import { scriptNotice, type ScriptNotice } from '@mandor/schema';
import { z } from 'zod';

import { locationOf, type LineWindow } from './parse-thrown.js';

/** A rejection nobody waited for, as the guest tells it: what it was, and the frames it has. */
export const unhandledSchema = z.object({ message: z.string(), stack: z.string() });

/**
 * What the console says of it: the script by the name of what holds it, the line where it was
 * thrown, or else where the promise was made, and what it was.
 */
export function unhandledNotice(
    { message, stack }: z.infer<typeof unhandledSchema>,
    span: LineWindow,
    name: string,
): ScriptNotice {
    const { line } = locationOf(stack, span);

    return line === undefined
        ? scriptNotice('unhandled-rejection-unplaced', { name, message })
        : scriptNotice('unhandled-rejection', { name, line, message });
}
