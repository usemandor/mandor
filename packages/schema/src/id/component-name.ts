/** The ends of a text that hold nothing a component is named with. */
const ENDS = /^[^a-zA-Z0-9._-]+|[^a-zA-Z0-9._-]+$/gu;

/** The characters a component is not named with. */
const UNNAMEABLE = /[^a-zA-Z0-9._-]+/gu;

/**
 * A text as the name of a component: its letters without accents, each run of the rest one `_`.
 * A text with nothing to name it by takes `fallback`.
 */
export function componentName(text: string, fallback = 'Schema'): string {
    const bare = text.normalize('NFD').replace(/\p{M}/gu, '');

    return bare.replace(ENDS, '').replace(UNNAMEABLE, '_') || fallback;
}
