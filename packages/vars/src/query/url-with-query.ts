import { encodeQueryName, encodeQueryValue, typedUrlText } from '@mandor/schema';

type Pair = readonly [string, string];

type Pairs = readonly Pair[];

/** The pairs to append: `written` are query rows, `literal` are values such as a credential. */
export type QueryPairs = {
    written: Pairs;
    literal?: Pairs | undefined;
    /** False sends the rows as typed: only what a request cannot hold is encoded. */
    encode?: boolean | undefined;
};

function encodedPair([name, value]: Pair): string {
    return `${encodeQueryName(name)}=${encodeQueryValue(value)}`;
}

function typedPair([name, value]: Pair): string {
    return `${typedUrlText(name)}=${typedUrlText(value)}`;
}

/** A variable nothing filled, as it is left in the text. */
const HELD = /\{\{[^{}]*\}\}/gu;

/** The parser writes a host in lower case: a variable left in it keeps the name it was written with. */
function withWrittenNames(spelled: string, written: string): string {
    const names = written.match(HELD) ?? [];
    let next = 0;

    return spelled.replace(HELD, (held) => {
        const at = names.findIndex(
            (name, index) => index >= next && name.toLowerCase() === held.toLowerCase(),
        );

        next = at < 0 ? next : at + 1;

        return names[at] ?? held;
    });
}

/**
 * `url` with the pairs after whatever query it already has, which is left as it was:
 * `searchParams` would write all of it again in its own spelling. Throws a `TypeError` on a
 * url that is not absolute.
 */
export function urlWithQuery(
    url: string,
    { written, literal = [], encode = true }: QueryPairs,
): string {
    const parsed = new URL(url);
    const appended = [
        ...written.map(encode ? encodedPair : typedPair),
        ...literal.map(([name, value]) => new URLSearchParams([[name, value]]).toString()),
    ];
    const query = [parsed.search.slice(1), ...appended].filter((part) => part !== '');

    if (appended.length > 0) {
        // The setter takes one leading `?` for its own: a row that starts with one keeps it.
        parsed.search = `?${query.join('&')}`;
    }

    return withWrittenNames(parsed.toString(), url);
}
