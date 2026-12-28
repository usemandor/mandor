import { ownScriptsOrNothing } from '../script/own-scripts.js';
import type { RequestExample } from './request-example.js';
import type { RequestItem, SendableBase } from './request-item.js';
import type { RequestLine } from './request-line.js';
import type { SendableBody } from './sendable-body.js';

/** The lines somebody sends, named only: a row half typed is not a line of the file yet. */
function named<T extends { key: string }>(lines: readonly T[]): T[] {
    return lines.filter((line) => line.key !== '');
}

/** A list with no named line is no list: the key leaves the file. */
function namedOrNothing<T extends { key: string }>(lines: readonly T[]): T[] | undefined {
    const kept = named(lines);

    return kept.length === 0 ? undefined : kept;
}

/** A query keeps a value with no name as well: `=c` is sent. */
function queryOrNothing(lines: readonly RequestLine[]): RequestLine[] | undefined {
    const kept = lines.filter((line) => line.key !== '' || line.value !== '');

    return kept.length === 0 ? undefined : kept;
}

/** A body made of fields keeps the named ones: a half typed field is not in the file. */
function withNamedFields<Body extends { fields: readonly { key: string }[] }>(body: Body): Body {
    return { ...body, fields: named(body.fields) };
}

/** Only an older version wrote a path in a binary body: with none, the file has no key for it. */
function withoutEmptyFile(body: SendableBody): object {
    if (!('file' in body)) {
        return body;
    }

    const { file, ...rest } = body;

    return file === '' ? rest : body;
}

function writtenExample<B extends SendableBody>(example: RequestExample<B>): object {
    const body = example.request?.body;

    return body === undefined
        ? example
        : { ...example, request: { ...example.request, body: withoutEmptyFile(body) } };
}

/** What the file keeps of the body. No body leaves the key out. */
function bodyOf(body: SendableBody): object | undefined {
    if (body.type === 'none') {
        return undefined;
    }

    if ('fields' in body) {
        return withNamedFields(body);
    }

    return withoutEmptyFile(body);
}

/** The keys of the file that say where any sendable item goes, before what it sends. */
export function addressBody(
    item: Pick<SendableBase, 'url' | 'query' | 'headers' | 'pathParams'>,
): Record<string, unknown> {
    return {
        url: item.url === '' ? undefined : item.url,
        query: queryOrNothing(item.query),
        headers: namedOrNothing(item.headers),
        pathParams: namedOrNothing(item.pathParams),
    };
}

/** The keys of the file any sendable item writes after what it sends. */
export function closingBody<B extends SendableBody>(
    item: Omit<RequestItem<B>, 'method' | 'body' | 'bodySchema' | 'bodyRequired'>,
): Record<string, unknown> {
    const { examples, notInheritedResponses = [], settings, description } = item;

    return {
        examples: examples.length === 0 ? undefined : examples.map(writtenExample),
        notInheritedResponses:
            notInheritedResponses.length === 0 ? undefined : notInheritedResponses,
        settings,
        description,
        scripts: ownScriptsOrNothing(item.scripts),
        // Last, where an importer that writes its own over these keys has always put it.
        auth: item.auth,
    };
}

/**
 * The keys a request writes beside the envelope of the collection. All of them are named every
 * time, with nothing behind the ones the request does not have: that is what tells the writer
 * the field is gone. The settings are written whole: a turned-off check has to show in the
 * diff of the repo. A line the user is still writing travels in the request but not in the
 * file: the file receives the named ones only. A request as it leaves writes the same way: an
 * import that holds a GraphQL body writes it, then reads it in its current form (`currentItemOf`).
 */
export function requestItemBody<B extends SendableBody>(
    request: RequestItem<B>,
): Record<string, unknown> {
    const { method, body, bodySchema, bodyRequired } = request;

    return {
        method,
        ...addressBody(request),
        body: bodyOf(body),
        bodySchema,
        bodyRequired,
        ...closingBody(request),
    };
}
