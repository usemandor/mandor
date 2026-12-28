import type { CurlNotice, RequestLine } from '@mandor/schema';

import type { CurlArg } from './curl-args.js';

type Rows = { rows: RequestLine[]; notices: CurlNotice[] };

function row(key: string, value: string): RequestLine {
    return { key, value, enabled: true };
}

/** `Name: value`, `Name;` (sent empty) or `Name:` (curl removes it). Returns null for nothing. */
function parseHeader(text: string): [string, string] | null | undefined {
    const colon = text.indexOf(':');

    if (colon >= 0) {
        const value = text.slice(colon + 1).trim();

        return value === '' ? null : [text.slice(0, colon).trim(), value];
    }

    return text.endsWith(';') ? [text.slice(0, -1).trim(), ''] : undefined;
}

/** The name of each `-H` with nothing after its colon: curl sends no header of that name. */
function removedByHeader(args: readonly CurlArg[]): string[] {
    return args.flatMap(({ name, value }) =>
        name === 'header' && value !== null && !value.startsWith('@') && parseHeader(value) === null
            ? [value.slice(0, value.indexOf(':')).trim()]
            : [],
    );
}

/** The headers the command tells curl not to send: by `-H`, or by an empty `-A`. */
export function removedHeaders(args: readonly CurlArg[]): string[] {
    const agent = args.findLast((arg) => arg.name === 'user-agent')?.value;

    return [...removedByHeader(args), ...(agent === '' ? ['User-Agent'] : [])];
}

function addHeader(text: string, found: Rows): void {
    if (text.startsWith('@')) {
        found.notices.push({ code: 'headerFile', subject: text.slice(1) });

        return;
    }

    const parsed = parseHeader(text);

    if (parsed === undefined) {
        found.notices.push({ code: 'unsupportedOption', subject: '--header' });

        return;
    }

    if (parsed !== null) {
        found.rows.push(row(parsed[0], parsed[1]));
    }
}

function addUserAgent(value: string, found: Rows): void {
    found.rows.push(row('User-Agent', value));
}

// `;auto` asks curl to set the referer again on each redirect; the header is the address alone,
// and with none curl sends no header.
function addReferer(value: string, found: Rows): void {
    const address = value.replace(/;auto$/, '');

    if (address !== '') {
        found.rows.push(row('Referer', address));
    }
}

// A cookie of `-b` joins the Cookie header already written, because a request sends one.
function addCookie(value: string, found: Rows): void {
    if (!value.includes('=')) {
        found.notices.push({ code: 'cookieFile', subject: value });

        return;
    }

    const written = found.rows.find((header) => header.key.toLowerCase() === 'cookie');

    if (written === undefined) {
        found.rows.push(row('Cookie', value));

        return;
    }

    written.value = `${written.value}; ${value}`;
}

/** `-r` names the bytes; the header says what they count. */
function addRange(value: string, found: Rows): void {
    found.rows.push(row('Range', `bytes=${value}`));
}

/** What each header option adds, by its name; the other options are not headers. */
const HEADER_OF_OPTION: ReadonlyMap<string, (value: string, found: Rows) => void> = new Map([
    ['header', addHeader],
    ['user-agent', addUserAgent],
    ['referer', addReferer],
    ['cookie', addCookie],
    ['range', addRange],
]);

/**
 * The headers of `-H`, `-A`, `-e`, `-b` and `-r`, in the order the command wrote them. The
 * last four options are named as the header they write, which a `-H` that removes it wins over.
 */
export function headerRowsOf(args: readonly CurlArg[]): Rows {
    const found: Rows = { rows: [], notices: [] };
    const dropped = new Set(removedByHeader(args).map((name) => name.toLowerCase()));

    for (const { name, value } of args) {
        if (value !== null && (name === 'header' || !dropped.has(name))) {
            HEADER_OF_OPTION.get(name)?.(value, found);
        }
    }

    return found;
}
