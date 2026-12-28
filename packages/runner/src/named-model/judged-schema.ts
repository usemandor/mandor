import {
    type NamedSchemas,
    resolvedSchema,
    type UncheckedModel,
    uncheckedReason,
} from '@mandor/validate';

/** What to say of the models nothing was judged by: those not there at once, the rest each. */
function skippedNote(unchecked: UncheckedModel[]): string | undefined {
    const names = unchecked
        .filter(({ why }) => why === 'missing')
        .map(({ name }) => `"${name}"`)
        .join(', ');
    const missing =
        names === '' ? [] : [`No model is called ${names}, so what it asks was not checked.`];
    const unread = unchecked
        .filter(({ why }) => why !== 'missing')
        .map((model) => `The model "${model.name}" was not checked: ${uncheckedReason(model)}.`);
    const note = [...missing, ...unread].join(' ');

    return note === '' ? undefined : note;
}

/**
 * A schema as it is checked: whole, with the models it calls, and what to tell when one of them
 * was not judged by, since what it would have asked is then asked by nobody.
 */
export function judgedSchema(
    text: string,
    models: NamedSchemas = new Map(),
): { text: string; skipped: string | undefined } {
    const { text: whole, unchecked } = resolvedSchema(text, models);

    return { text: whole, skipped: skippedNote(unchecked) };
}
