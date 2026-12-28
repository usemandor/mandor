/** An escape of a byte: what a path value already says in the spelling of a url. */
const ESCAPE = /(%[\da-f]{2})/iu;

/** An escape, or a mark of a label or a matrix value: `.a,b` or `;name=a` was written for a url. */
const ESCAPE_OR_MARK = /(%[\da-f]{2}|[;=,])/iu;

/** How such a value opens. */
const MARKED = /^[.;]/u;

/**
 * The value of a path parameter as it goes on the wire, inside one segment: an escape written in
 * it leaves as it is, as in a row of the query, and the rest is encoded, a `%` that starts no
 * escape with it. A `+` is a plus in a path, so it is encoded as well. A value that opens as a
 * label or a matrix one keeps its marks too.
 */
export function encodePathValue(text: string): string {
    return MARKED.test(text) ? encodeMarkedPathValue(text) : encodedBut(text, ESCAPE);
}

/** The same of a piece of a label or a matrix value, which need not open as one. */
export function encodeMarkedPathValue(text: string): string {
    return encodedBut(text, ESCAPE_OR_MARK);
}

function encodedBut(text: string, kept: RegExp): string {
    return (
        text
            // The capture keeps what was split by: every odd part leaves as it is.
            .split(kept)
            .map((part, index) => (index % 2 === 1 ? part : encodeURIComponent(part)))
            .join('')
    );
}
