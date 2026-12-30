import { namedRefsIn, resolvedSchema, type ResolvedSchema } from '@mandor/validate';

/** A schema whose models could not be read: judged without them, each one named as unchecked. */
export function withoutModels(text: string): ResolvedSchema {
    return {
        text: resolvedSchema(text, new Map()).text,
        unchecked: namedRefsIn(text).map((name) => ({ name, why: 'unreadable' })),
    };
}
