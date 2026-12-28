import { decodedEscapes, literalEscapes } from '../escape/percent-escapes.js';
import type { RequestLine } from '../request/request-line.js';
import { scanTemplate, type TemplateSegment } from '../resolution/scan-template.js';

/** What a query row already says in the spelling of a url: an escape of a byte, or a `+`. */
const WRITTEN = /(%[\da-f]{2}|\+)/iu;

/**
 * The escapes undone after encoding: a query holds `! $ ( ) * , : @ / ?` and `~` as they are,
 * so what was pasted with them leaves with the same bytes. Still encoded: `;`, which some
 * servers (older Go and Python) read as a separator or drop the param for; `[ ] { } | \ ^` and
 * the backtick, which Tomcat refuses with a 400; and `'`, which `URL` encodes anyway, so that a
 * file and the redaction say what is sent.
 */
const PLAIN_IN_NAME = /%(?:21|24|28|29|2C|2F|3A|3F|40|7E)/g;

/** A value keeps `=` as well: the first one of the pair has already ended the name. */
const PLAIN_IN_VALUE = /%(?:21|24|28|29|2C|2F|3A|3D|3F|40|7E)/g;

/** A text encoded as a form encodes it, a space as `%20`, with the plain characters back. */
function encoded(text: string, plain: RegExp): string {
    return new URLSearchParams([['', text]])
        .toString()
        .slice(1)
        .replaceAll('+', '%20')
        .replace(plain, (escape) => decodeURIComponent(escape));
}

/**
 * A text of a query row as it goes on the wire. What is written is part of a url: its `%XX`
 * escapes and its `+` leave as they are, as Postman and Insomnia send them. A `%` that starts
 * no escape is encoded.
 */
function sentText(text: string, plain: RegExp): string {
    return (
        text
            // The capture keeps what was split by: every odd part leaves as it is.
            .split(WRITTEN)
            .map((part, index) => (index % 2 === 1 ? part : encoded(part, plain)))
            .join('')
    );
}

/** The name of a query row as it goes on the wire. */
export function encodeQueryName(text: string): string {
    return sentText(text, PLAIN_IN_NAME);
}

/** The value of a query row as it goes on the wire. */
export function encodeQueryValue(text: string): string {
    return sentText(text, PLAIN_IN_VALUE);
}

/** What the URL parser drops, trims or reads as the fragment: controls, the space and `#`. */
const LOST_BY_THE_PARSER = /[\p{Cc} #]/gu;

/**
 * A text of a url sent as typed, encoding off: whatever a request can hold stays, and what the
 * URL parser would not keep is encoded before it reads the text.
 */
export function typedUrlText(text: string): string {
    return text.replace(LOST_BY_THE_PARSER, (lost) => encodeURIComponent(lost));
}

/** A literal value, spelled so that the query row that holds it sends it unchanged. */
export function literalQueryText(value: string): string {
    return literalEscapes(value).replaceAll('+', '%2B');
}

/** What a server reads in a query row: a `+` as a space and the escapes decoded. */
export function readQueryText(text: string): string {
    return decodedEscapes(text.replaceAll('+', ' '));
}

function sentSegment(segment: TemplateSegment, encode: (literal: string) => string): string {
    if (segment.kind === 'variable') {
        return `{{${segment.name}}}`;
    }

    return encode(segment.text);
}

function sentTemplate(text: string, encode: (literal: string) => string): string {
    return scanTemplate(text)
        .map((segment) => sentSegment(segment, encode))
        .join('');
}

/** Whether a query row goes out: switched on, with a name, or a value that has none. */
export function isSentQueryRow(line: Pick<RequestLine, 'enabled' | 'key' | 'value'>): boolean {
    return line.enabled && (line.key !== '' || line.value !== '');
}

/** The value of a row as its pair carries it: nothing at all for a name written with no `=`. */
export function queryValueOf(
    line: Pick<RequestLine, 'bare' | 'value'>,
    resolved: string,
): string | null {
    return line.bare === true && line.value === '' ? null : resolved;
}

/** A query row written into a url kept in a file: as it is sent, its placeholders left in. */
export function encodeQueryPairTemplate(name: string, value: string | null): string {
    const written = sentTemplate(name, encodeQueryName);

    return value === null ? written : `${written}=${sentTemplate(value, encodeQueryValue)}`;
}

/** A query row written into a url kept in a file with encoding off: as typed, placeholders left in. */
function typedQueryPairTemplate(name: string, value: string | null): string {
    const written = sentTemplate(name, typedUrlText);

    return value === null ? written : `${written}=${sentTemplate(value, typedUrlText)}`;
}

/** How a row of the url kept in a file is written, so the file says what is sent. */
export function sentPairTemplateOf(encodeUrl: boolean | undefined) {
    return encodeUrl === false ? typedQueryPairTemplate : encodeQueryPairTemplate;
}
