import { opensslWords } from '../network/openssl-words.js';

/** How the library tells that no connection could be made. */
const WRAPPED = /^No connection established\. Last error: (.*?)\. Resolution note: (.*)$/s;

/** When it happened, which the call says by itself. */
const STAMP = / \(\d{4}-\d\d-\d\dT[\d:.]+Z\)/g;

/** What the library says when all it saw is that HTTP/2 never started. */
const WORDS: ReadonlyMap<string, string> = new Map([
    ['Failed to connect', 'The connection was closed before any HTTP/2'],
    ['Protocol error', 'What answered does not speak HTTP/2'],
]);

/** What says nothing of the failure: advice on flags of Node, and the notes behind a deadline. */
const NOISE: readonly [RegExp, string][] = [
    [/; if the root CA is installed locally, try running Node\.js with --use-system-ca/g, ''],
    [/^(Deadline exceeded after [\d.]+s),.*$/s, '$1'],
];

/** The cause of a connection that failed, without the wrapping of the library nor its noise. */
export function connectionWords(details: string): string {
    return NOISE.reduce(
        (words, [pattern, plain]) => words.replace(pattern, plain),
        opensslWords(causeOf(details)),
    );
}

function causeOf(details: string): string {
    const wrapped = WRAPPED.exec(details);

    if (wrapped === null) {
        return details;
    }

    // Both groups take part in every match, if only as nothing.
    const note = String(wrapped[2]);
    const cause = String(wrapped[1])
        .replace(STAMP, '')
        .replace(/^Error: /, '');

    // With nothing tried, the resolver is the only one with something to say.
    if (cause === 'null' || cause === 'undefined') {
        return note;
    }

    return WORDS.get(cause) ?? cause;
}
