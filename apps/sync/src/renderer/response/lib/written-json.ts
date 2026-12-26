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
const OPEN_BRACE = 123;
const CLOSE_BRACE = 125;
const ZERO = 48;
const NINE = 57;
const NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const KEY_COLON = /\s*:/y;
/** A name the engine lists before the others, by its number, wherever the document wrote it. */
const INDEX_NAME = /^"(?:0|[1-9]\d*)"$/;
const SOME_INDEX_NAME = /"(?:0|[1-9]\d*)"\s*:/;
/** The highest name that is an index: a longer number is a name like any other. */
const LAST_INDEX = 4_294_967_294;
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

function isName(text: string, end: number): boolean {
    KEY_COLON.lastIndex = end;

    return KEY_COLON.test(text);
}

/** A number the parser would rewrite, standing where a value does: a key is never a number. */
function isRewritten(text: string, source: string, end: number): boolean {
    if (!isSuspect(source) || !NUMBER.test(source)) {
        return false;
    }

    return !isName(text, end) && (LAST_ZERO.test(source) || String(Number(source)) !== source);
}

/** What the token from `at` to `end` becomes: a marked string, or `undefined` to keep it. */
type Rewrite = (text: string, at: number, end: number) => string | undefined;

function markedNumber(text: string, at: number, end: number): string | undefined {
    if (!startsNumber(text.charCodeAt(at))) {
        return undefined;
    }

    const source = text.slice(at, end);

    return isRewritten(text, source, end) ? `"${MARK}${source}"` : undefined;
}

/** A name that is an index, marked so the object keeps it where it was written. */
function markedName(text: string, at: number, end: number): string | undefined {
    if (text.charCodeAt(at) !== QUOTE || !startsNumber(text.charCodeAt(at + 1))) {
        return undefined;
    }

    const token = text.slice(at, end);

    return INDEX_NAME.test(token) && isName(text, end) ? `"${MARK}${token.slice(1)}` : undefined;
}

function markedInOrder(text: string, at: number, end: number): string | undefined {
    return markedName(text, at, end) ?? markedNumber(text, at, end);
}

function marked(text: string, rewrite: Rewrite): string {
    let out = '';
    let copied = 0;
    let at = 0;

    while (at < text.length) {
        const end = afterToken(text, at, text.charCodeAt(at));
        const written = rewrite(text, at, end);

        if (written !== undefined) {
            out += `${text.slice(copied, at)}${written}`;
            copied = end;
        }

        at = end;
    }

    return out + text.slice(copied);
}

/** What an object being read has named so far. */
type Named = { index: number; other: boolean };

/** Whether the engine would list the next name of an object somewhere it was not written. */
function isMoved(object: Named, token: string): boolean {
    const index = INDEX_NAME.test(token) ? Number(token.slice(1, -1)) : Infinity;

    if (index > LAST_INDEX) {
        object.other = true;

        return false;
    }

    const moved = object.other || index < object.index;

    object.index = index;

    return moved;
}

/** Takes one token into the objects open around it, and tells whether it is a name that moves. */
function followNames(open: Named[], text: string, at: number, end: number): boolean {
    const code = text.charCodeAt(at);

    if (code === OPEN_BRACE) {
        open.push({ index: 0, other: false });
    }

    if (code === CLOSE_BRACE) {
        open.pop();
    }

    const object = open.at(-1);
    const isKey = code === QUOTE && object !== undefined && isName(text, end);

    return isKey && isMoved(object, text.slice(at, end));
}

/** Whether some object of the document would not be listed as written. */
function isReordered(text: string): boolean {
    const open: Named[] = [];
    let at = SOME_INDEX_NAME.test(text) ? 0 : text.length;

    while (at < text.length) {
        const end = afterToken(text, at, text.charCodeAt(at));

        if (followNames(open, text, at, end)) {
            return true;
        }

        at = end;
    }

    return false;
}

/** Reads a JSON text, its numbers kept as written. Throws where `JSON.parse` does. */
export function readJson(text: string): unknown {
    return JSON.parse(marked(text, markedNumber)) as unknown;
}

/**
 * The same reading with each object holding its names in the order of the document. Where the
 * engine would move one, the names that are indices carry a mark: they are shown through
 * `nameText`. A document already in that order, such as one keyed by rising ids, is read as is.
 */
export function readJsonInOrder(text: string): unknown {
    const rewrite = isReordered(text) ? markedInOrder : markedNumber;

    return JSON.parse(marked(text, rewrite)) as unknown;
}

/** A name of an object read in order, as the document wrote it. */
export function nameText(name: string): string {
    return name.startsWith(MARK) ? name.slice(MARK.length) : name;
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
