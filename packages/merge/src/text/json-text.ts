import { maskedTemplates } from '@mandor/validate';

/** A text, a comment or a variable: what has to be told apart before the rest reads as JSON. */
const PIECES = /"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|\{\{[^}"\\\n]*\}\}/gu;

/** How what is not a text reads as JSON, by what it opens with; a text stays as written. */
const READ = new Map<string, (piece: string) => string>([
    // A sign outside the basic plane takes two places, and keeps both.
    ['/', (piece) => piece.replace(/[^\n]/gu, (sign) => ' '.repeat(sign.length))],
    ['{', maskedTemplates],
]);

/**
 * A body as its editor reads it, every letter where it was: comments are blank, and a variable
 * written outside a text stands for a value.
 */
export function jsonCodeOf(text: string): string {
    return text.replace(PIECES, (piece) => READ.get(piece.charAt(0))?.(piece) ?? piece);
}

/** A text, or a comma with nothing but the close after it. */
const LAST_COMMAS = /"(?:[^"\\\n]|\\.)*"|,(?=\s*[}\]])/gu;

/** The editor keeps a comma after the last entry; the parser would not read past it. */
function withoutLastCommas(code: string): string {
    return code.replace(LAST_COMMAS, (piece) => (piece.length === 1 ? ' ' : piece));
}

/** A text, or the colon that makes a key of the one before it. */
const COLONS = /"(?:[^"\\]|\\.)*"|:/gu;

/** How many keys a JSON text keeps once read, or nothing when it does not read. */
function keysKept(code: string): number | undefined {
    // The whole value is handed over as well, and hangs from no key of the text.
    let kept = -1;

    function count(this: unknown, _key: string, value: unknown): unknown {
        kept += Array.isArray(this) ? 0 : 1;

        return value;
    }

    try {
        JSON.parse(code, count);
    } catch {
        return undefined;
    }

    return kept;
}

/**
 * A JSON object or list that says each key of an object once, as a body is written: with its
 * comments, its variables and a comma after the last entry. The parser keeps only the last of a
 * key said twice, so it then keeps fewer keys than the text says.
 */
export function isCleanJson(text: string): boolean {
    const code = withoutLastCommas(jsonCodeOf(text));
    const start = code.trimStart();
    const said = [...code.matchAll(COLONS)].filter(([piece]) => piece === ':').length;

    return (start.startsWith('{') || start.startsWith('[')) && keysKept(code) === said;
}
