import type { TextRange } from '../text-range/range-of-pointer.js';

/** The characters a pattern reads as its own. */
const PATTERN_CHARS = /[.*+?^${}()|[\]\\]/gu;

/** Any of the quotes a text is written with. */
const QUOTE = '["\'`]';

function literal(text: string): string {
    return text.replace(PATTERN_CHARS, '\\$&');
}

/**
 * The name of the first `$ref` written with it between quotes, escaped or not, as a key or an
 * assignment: a schema and a script write it alike. The text is searched and never run nor read
 * as code, so a name a script builds is not found.
 */
export function refCallIn(text: string, name: string, from = 0): TextRange | undefined {
    const call = new RegExp(
        String.raw`\$ref\\?${QUOTE}?\]?\s*[:=]\s*\\?(${QUOTE})(${literal(name)})\\?\1`,
        'dgu',
    );

    call.lastIndex = from;

    const span = call.exec(text)?.indices?.[2];

    return span === undefined ? undefined : { from: span[0], to: span[1] };
}

/** A name a discriminator maps a value to, which no `$ref` says. */
function mappedIn(text: string, name: string, from: number): TextRange | undefined {
    const mapping = text.indexOf('"mapping"', from);
    const quoted = mapping === -1 ? -1 : text.indexOf(`"${name}"`, mapping);

    return quoted === -1 ? undefined : { from: quoted + 1, to: quoted + 1 + name.length };
}

/**
 * Where a text calls a model first, to take a caret there; with `after`, the first one from the
 * field of that name on.
 */
export function refSpanIn(text: string, name: string, after?: string): TextRange | undefined {
    const field = after === undefined ? -1 : text.search(`"${literal(after)}"\\s*:`);
    const from = Math.max(field, 0);

    return refCallIn(text, name, from) ?? mappedIn(text, name, from);
}
