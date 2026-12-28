/** The characters a pattern reads as its own. */
const PATTERN_CHARS = /[.*+?^${}()|[\]\\]/gu;

/** Any of the quotes a script writes a text with. */
const QUOTE = '["\'`]';

/** A `$ref` written with that name between quotes, escaped or not, as a key or an assignment. */
function callOf(name: string): RegExp {
    const written = name.replace(PATTERN_CHARS, '\\$&');

    return new RegExp(String.raw`\$ref\\?${QUOTE}?\]?\s*[:=]\s*\\?(${QUOTE})${written}\\?\1`, 'u');
}

function field(value: unknown, key: string): unknown {
    return (value as Record<string, unknown> | null | undefined)?.[key];
}

/**
 * The places of the scripts of a file that write a call to a model. Their text is searched and
 * never run nor read as code, so a name a script builds is not found.
 */
export function scriptRefsIn(file: unknown, name: string): string[] {
    const scripts = Object.entries(Object(field(file, 'scripts')) as Record<string, unknown>);

    // Most files have none, and a pattern is not built to search nothing.
    if (scripts.length === 0) {
        return [];
    }

    const written = callOf(name);

    return scripts
        .filter(([, script]) => written.test(String(field(script, 'source'))))
        .map(([event]) => `/scripts/${event}/source`);
}
