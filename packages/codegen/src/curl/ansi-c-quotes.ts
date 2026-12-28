type Mode = 'outside' | 'single' | 'double';
type Step = { text: string; next: number; mode: Mode };
type Escape = { value: string; length: number };
type StepAt = (text: string, index: number, mode: Mode) => Step | null;

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
    a: '\x07',
    b: '\b',
    e: '\x1b',
    E: '\x1b',
    f: '\f',
    n: '\n',
    r: '\r',
    t: '\t',
    v: '\v',
    '\\': '\\',
    "'": "'",
    '"': '"',
    '?': '?',
};

// The escapes that carry a number: the pattern after the backslash, the letter it starts with
// (not part of the number) and the base.
const NUMERIC_ESCAPES: readonly { lead: RegExp; letter: number; radix: number }[] = [
    { lead: /^x[0-9a-fA-F]{1,2}/, letter: 1, radix: 16 },
    { lead: /^u[0-9a-fA-F]{1,4}/, letter: 1, radix: 16 },
    { lead: /^U[0-9a-fA-F]{1,8}/, letter: 1, radix: 16 },
    { lead: /^[0-7]{1,3}/, letter: 0, radix: 8 },
];

const LAST_CODE_POINT = 0x10ffff;

/** An escape that writes one byte: bash puts it in the string as it is. */
const BYTE_ESCAPE = /\\(?:x([0-9a-fA-F]{1,2})|([0-7]{1,3}))/y;

/** How many bytes the character that starts with each leading byte of UTF-8 takes. */
const UTF8_LENGTHS: readonly { from: number; to: number; length: number }[] = [
    { from: 0xc2, to: 0xdf, length: 2 },
    { from: 0xe0, to: 0xef, length: 3 },
    { from: 0xf0, to: 0xf4, length: 4 },
];

const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function numericEscape(rest: string): Escape | null {
    for (const { lead, letter, radix } of NUMERIC_ESCAPES) {
        const match = lead.exec(rest);
        const code = match ? Number.parseInt(match[0].slice(letter), radix) : NaN;

        if (match && code <= LAST_CODE_POINT) {
            const value =
                radix === 8 ? String.fromCharCode(code & 0xff) : String.fromCodePoint(code);

            return { value, length: match[0].length };
        }
    }

    return null;
}

/** What follows a backslash: a known escape, a number, or the backslash and the letter as they are. */
function escapeOf(rest: string): Escape {
    const simple = SIMPLE_ESCAPES[rest.charAt(0)];

    if (simple !== undefined) {
        return { value: simple, length: 1 };
    }

    return numericEscape(rest) ?? { value: `\\${rest.charAt(0)}`, length: 1 };
}

function singleEscapeAt(text: string, index: number): Escape {
    const escape = escapeOf(text.slice(index + 1));

    return { value: escape.value, length: 1 + escape.length };
}

/** The byte an escape at `index` writes, and how long the escape is; null for anything else. */
function byteAt(text: string, index: number): { byte: number; length: number } | null {
    BYTE_ESCAPE.lastIndex = index;

    const match = BYTE_ESCAPE.exec(text);

    if (match === null) {
        return null;
    }

    const [escape, hex, octal = ''] = match;
    const byte = hex === undefined ? Number.parseInt(octal, 8) : Number.parseInt(hex, 16);

    return { byte: byte & 0xff, length: escape.length };
}

function decodedUtf8(bytes: number[]): string | null {
    try {
        return UTF8.decode(new Uint8Array(bytes));
    } catch {
        return null;
    }
}

/**
 * The character that several byte escapes write together, or null when they write none: a high
 * byte on its own stays the letter of that number, which is how Firefox copies it.
 */
function utf8At(text: string, index: number): Escape | null {
    const first = byteAt(text, index)?.byte ?? 0;
    const size = UTF8_LENGTHS.find(({ from, to }) => first >= from && first <= to)?.length ?? 0;
    const bytes: number[] = [];
    let length = 0;

    while (bytes.length < size) {
        const next = byteAt(text, index + length);

        if (next === null) {
            return null;
        }

        bytes.push(next.byte);
        length += next.length;
    }

    const value = size === 0 ? null : decodedUtf8(bytes);

    return value === null ? null : { value, length };
}

/** One letter of a `$'…'` body: what a backslash and its escapes mean, or the letter itself. */
function letterAt(text: string, index: number): Escape {
    if (text.charAt(index) !== '\\') {
        return { value: text.charAt(index), length: 1 };
    }

    return utf8At(text, index) ?? singleEscapeAt(text, index);
}

/** Reads the body of a `$'…'` string from just after its opening, or null when it never closes. */
function readAnsiC(text: string, start: number): { decoded: string; end: number } | null {
    let decoded = '';
    let index = start;

    while (index < text.length) {
        if (text.charAt(index) === "'") {
            return { decoded, end: index + 1 };
        }

        const letter = letterAt(text, index);

        decoded += letter.value;
        index += letter.length;
    }

    return null;
}

function quoteSingle(text: string): string {
    return `'${text.replaceAll("'", "'\\''")}'`;
}

/** The quote that opens or closes each mode; any other letter leaves the mode as it was. */
const MODE_AFTER: Readonly<Record<Mode, ReadonlyMap<string, Mode>>> = {
    outside: new Map([
        ["'", 'single'],
        ['"', 'double'],
    ]),
    single: new Map([["'", 'outside']]),
    double: new Map([['"', 'outside']]),
};

/** A backslash keeps the letter after it as it is, quote or not. */
function escapedStep(text: string, index: number, mode: Mode): Step | null {
    if (!text.startsWith('\\', index)) {
        return null;
    }

    return { text: text.slice(index, index + 2), next: index + 2, mode };
}

/** A `$'…'` that closes, rewritten between plain single quotes. */
function ansiCStep(text: string, index: number, mode: Mode): Step | null {
    const ansi = text.startsWith("$'", index) ? readAnsiC(text, index + 2) : null;

    if (ansi === null) {
        return null;
    }

    return { text: quoteSingle(ansi.decoded), next: ansi.end, mode };
}

/** What a letter can start in each mode, tried in order: inside single quotes, nothing does. */
const STEPS_OF_MODE: Readonly<Record<Mode, readonly StepAt[]>> = {
    outside: [escapedStep, ansiCStep],
    double: [escapedStep],
    single: [],
};

function stepOf(text: string, index: number, mode: Mode): Step {
    const char = text.charAt(index);

    for (const stepAt of STEPS_OF_MODE[mode]) {
        const step = stepAt(text, index, mode);

        if (step !== null) {
            return step;
        }
    }

    return { text: char, next: index + 1, mode: MODE_AFTER[mode].get(char) ?? mode };
}

/**
 * Rewrites every `$'…'` of bash, which `shell-quote` reads as a `$` and a quote, into the same
 * text between plain single quotes. Only outside other quotes: inside them `$'` is two letters.
 * Chrome writes its «Copy as cURL (bash)» this way. A string that never closes stays as it was.
 */
export function expandAnsiCQuotes(text: string): string {
    let expanded = '';
    let mode: Mode = 'outside';
    let index = 0;

    while (index < text.length) {
        const step = stepOf(text, index, mode);

        expanded += step.text;
        index = step.next;
        mode = step.mode;
    }

    return expanded;
}
