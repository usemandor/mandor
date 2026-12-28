import { goesAsLatin1 } from './latin-header.js';

/** What a Go literal cannot hold as it came; every other control character goes as `\xNN`. */
const ESCAPES: Readonly<Partial<Record<string, string>>> = {
    '\\': '\\\\',
    '"': '\\"',
    '\n': '\\n',
    '\r': '\\r',
    '\t': '\\t',
    // The compiler refuses a byte order mark inside source, even inside a string.
    '﻿': '\\ufeff',
};

function escapedChar(char: string): string {
    const code = char.charCodeAt(0);

    return (
        ESCAPES[char] ??
        (code < 0x20 || code === 0x7f ? `\\x${code.toString(16).padStart(2, '0')}` : char)
    );
}

/**
 * A Go interpreted string literal: backslash and quote escaped, and every control character as
 * `\n`, `\r`, `\t` or `\xNN`, so a value of a collection someone else wrote never closes it. JSON
 * comes close but leaves DEL and the byte order mark as they came and writes a lone surrogate as
 * `\ud800`, which Go refuses; here that becomes U+FFFD, as the file the code is saved to would.
 */
export function quote(text: string): string {
    return `"${Array.from(text.toWellFormed(), escapedChar).join('')}"`;
}

function byteEscaped(char: string): string {
    const code = char.charCodeAt(0);

    return code > 0x7f ? `\\x${code.toString(16)}` : escapedChar(char);
}

/** A Go string holds bytes: past ASCII they are spelled, or Go would write the two of UTF-8. */
export function headerQuote(value: string): string {
    return goesAsLatin1(value) ? `"${Array.from(value, byteEscaped).join('')}"` : quote(value);
}

/** The fields of a composite literal, their values lined up as gofmt does. */
export function alignedFields(fields: [string, string][]): string[] {
    const width = Math.max(...fields.map(([key]) => key.length)) + 2;

    return fields.map(([key, value]) => `\t${`${key}:`.padEnd(width)}${value},`);
}
