import { z } from 'zod';

/**
 * A field the tools tell an agent about in one line and check whole when it arrives. A deep shape
 * listed in every tool that takes it is weight the agent carries on each turn; `outline` says what
 * it holds, and `schema` still refuses what it does not, naming the field.
 */
export function outlinedObject<T>(outline: string, schema: z.ZodType<T>) {
    return z.unknown().meta({ type: 'object', description: outline }).pipe(schema);
}

/** The same for a list. */
export function outlinedList<T>(outline: string, schema: z.ZodType<T>) {
    return z.unknown().meta({ type: 'array', description: outline }).pipe(schema);
}
