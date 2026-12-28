import { type NamedSchemas, resolvedSchema } from '@mandor/validate';

/**
 * A schema as it is checked: whole, with the models it calls, and what to tell when one of them
 * is not there, since what it would have asked is then asked by nobody.
 */
export function judgedSchema(
    text: string,
    models: NamedSchemas = new Map(),
): { text: string; missing: string | undefined } {
    const { text: whole, unresolved } = resolvedSchema(text, models);
    const names = unresolved.map((name) => `"${name}"`).join(', ');
    const missing =
        unresolved.length === 0
            ? undefined
            : `No model is called ${names}, so what it asks was not checked.`;

    return { text: whole, missing };
}
