import {
    bodyContentType,
    SEND_DEFAULT_HEADERS,
    type CurlNotice,
    type RequestBody,
    type RequestLine,
} from '@mandor/schema';

type SentWith = (body: RequestBody) => boolean;

function always(): boolean {
    return true;
}

function typed(body: RequestBody): boolean {
    return bodyContentType(body) !== null;
}

/** The headers a send adds when the request writes none of the name, and with which bodies. */
const SENT_UNASKED: ReadonlyMap<string, SentWith> = new Map<string, SentWith>([
    ...SEND_DEFAULT_HEADERS.map(([name]): [string, SentWith] => [name, always]),
    ['host', always],
    ['connection', always],
    ['content-type', typed],
    ['content-length', (body) => body.type !== 'none'],
]);

/**
 * A notice for each header curl is told to leave out and Mandor sends all the same: a request has
 * no way to say «not this one». `written` are the headers of the command: a value there is sent
 * by both.
 */
export function keptHeaderNotices(
    removed: readonly string[],
    written: readonly RequestLine[],
    body: RequestBody,
): CurlNotice[] {
    const sentByBoth = new Set(
        written.filter((header) => header.value !== '').map((header) => header.key.toLowerCase()),
    );
    const named = new Map(removed.toReversed().map((name) => [name.toLowerCase(), name]));

    return [...named]
        .filter(([name]) => SENT_UNASKED.get(name)?.(body) === true && !sentByBoth.has(name))
        .map(([, subject]) => ({ code: 'headerKept', subject }));
}

/**
 * The rows an option implies, without those of a header the command removes. A body that has a
 * type of its own is sent with one all the same: the row stays, closer to curl's data.
 */
export function withoutRemoved(
    implied: readonly RequestLine[],
    removed: readonly string[],
    body: RequestBody,
): RequestLine[] {
    return implied.filter((header) => {
        const name = header.key.toLowerCase();

        return !removed.some(matching(name)) || (name === 'content-type' && typed(body));
    });
}

function matching(lowerName: string): (name: string) => boolean {
    return (name) => name.toLowerCase() === lowerName;
}
