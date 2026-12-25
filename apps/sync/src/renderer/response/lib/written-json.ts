/**
 * JSON read with its numbers as the document wrote them. A JavaScript number loses digits past
 * sixteen and writes `1.10` back as `1.1`; such a number is read as a string led by a mark, and
 * the rest stay numbers, so a body of megabytes is still read by the native parser.
 */

/**
 * No server can know it: the rest of the mark is drawn anew in each window. ASCII, so a body the
 * engine holds as one byte a character stays so.
 */
const MARK = `~${Math.random().toString(36).slice(2, 6)}`;
const MARKED_IN_TEXT = new RegExp(`"${MARK}([^"]*)"`, 'g');

const QUOTE = 34;
const MINUS = 45;
const ZERO = 48;
const NINE = 57;
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const KEY_COLON = /\s*:/y;
/** A point and a last zero, as money is written: the parser never writes that back. */
const LAST_ZERO = /\.\d*0$/;
const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

function isEscaped(text: string, at: number): boolean {
    let slashes = 0;

    while (text[at - 1 - slashes] === '\\') {
        slashes += 1;
    }

    return slashes % 2 === 1;
}

function afterString(text: string, open: number): number {
    let at = text.indexOf('"', open + 1);

    while (at !== -1 && isEscaped(text, at)) {
        at = text.indexOf('"', at + 1);
    }

    return at === -1 ? text.length : at + 1;
}

/** A digit, a sign, a point or the `e` of an exponent. */
function isNumberChar(code: number): boolean {
    return (
        (code >= ZERO && code <= NINE) ||
        code === 46 ||
        code === 101 ||
        code === 69 ||
        code === 43 ||
        code === MINUS
    );
}

function afterNumber(text: string, start: number): number {
    let at = start + 1;

    while (isNumberChar(text.charCodeAt(at))) {
        at += 1;
    }

    return at;
}

function startsNumber(code: number): boolean {
    return code === MINUS || (code >= ZERO && code <= NINE);
}

/** Where what starts at `at` ends: a string, a number or one other character. */
function afterToken(text: string, at: number, code: number): number {
    if (code === QUOTE) {
        return afterString(text, at);
    }

    return startsNumber(code) ? afterNumber(text, at) : at + 1;
}

/**
 * Whether a number may not come back as written: it has sixteen characters or more, an exponent,
 * a last zero or six zeros after its point. Most have none of those and are not looked at twice.
 */
function isSuspect(source: string): boolean {
    return (
        source.length >= 16 ||
        source.charCodeAt(source.length - 1) === ZERO ||
        source.includes('e') ||
        source.includes('E') ||
        source.includes('.000000')
    );
}

/** A number the parser would rewrite, standing where a value does: a key is never a number. */
function isRewritten(text: string, source: string, end: number): boolean {
    if (!isSuspect(source) || !NUMBER.test(source)) {
        return false;
    }

    KEY_COLON.lastIndex = end;

    return !KEY_COLON.test(text) && (LAST_ZERO.test(source) || String(Number(source)) !== source);
}

/** The text with each number the parser would rewrite turned into a marked string. */
function marked(text: string): string {
    let out = '';
    let copied = 0;
    let at = 0;

    while (at < text.length) {
        const code = text.charCodeAt(at);
        const end = afterToken(text, at, code);
        const source = startsNumber(code) ? text.slice(at, end) : '';

        if (isRewritten(text, source, end)) {
            out += `${text.slice(copied, at)}"${MARK}${source}"`;
            copied = end;
        }

        at = end;
    }

    return out + text.slice(copied);
}

/** Reads a JSON text, its numbers kept as written. Throws where `JSON.parse` does. */
export function readJson(text: string): unknown {
    return JSON.parse(marked(text)) as unknown;
}

/** Whether a value read here is a number of the document. */
export function isJsonNumber(value: unknown): boolean {
    return typeof value === 'number' || (typeof value === 'string' && value.startsWith(MARK));
}

/** A number read here, as the document wrote it. */
export function numberText(value: unknown): string {
    return typeof value === 'string' ? value.slice(MARK.length) : String(value);
}

/** A value read here laid out over lines, two spaces a level. */
export function layoutJson(value: unknown): string {
    return JSON.stringify(value, null, 2).replace(MARKED_IN_TEXT, '$1');
}

/** One spelling for every way of writing a number: its digits and the power of ten they end at. */
function spellingOf(written: string): string {
    const [, sign = '', whole = '', fraction = '', power = '0'] = DECIMAL.exec(written) ?? [];
    const digits = `${whole}${fraction}`.replace(/^0+/, '');
    const kept = digits.replace(/(?<!0)0+$/, '');
    const tens = Number(power) - fraction.length + digits.length - kept.length;

    return kept === '' ? '0' : `${sign}${kept}e${String(tens)}`;
}

/** Whether two numbers of a document are the same one, however each was written. */
export function sameNumber(left: unknown, right: unknown): boolean {
    return spellingOf(numberText(left)) === spellingOf(numberText(right));
}
