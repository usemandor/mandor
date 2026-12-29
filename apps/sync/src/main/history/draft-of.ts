import { DROPPED_HEADERS } from '@mandor/interop-formats';
import type { HistoryDraft } from '@mandor/ipc';
import { environmentScope, namedSecretsOf, type EnvironmentPlace } from '@mandor/runner';
import {
    type AuthConfig,
    bodyContentType,
    GRAPHQL_REQUEST_ITEM_KIND,
    type GraphqlBlock,
    graphqlBlockSchema,
    type HistoryEntry,
    REQUEST_ITEM_KIND,
    type RequestBody,
    type RequestItem,
    type RequestLine,
    SEND_DEFAULT_HEADERS,
    type SendableItem,
} from '@mandor/schema';

import { draftBodyOf } from './draft-body.js';
import { namedHeader, secretNamer } from './secret-namer.js';

type Header = [string, string];

type Address = Omit<RequestItem, 'method' | 'body'>;

/** The bodies whose type a send writes by itself, whatever else it says of it. */
const OWN_TYPE = new Set<RequestBody['type']>(['urlencoded', 'form']);

/** A header a send lays down by itself, which the request would only repeat or contradict. */
function laidBySend([name, value]: Header, body: RequestBody): boolean {
    const lower = name.toLowerCase();

    if (lower === 'content-type') {
        return OWN_TYPE.has(body.type) || value === bodyContentType(body);
    }

    return (
        DROPPED_HEADERS.some((dropped) => dropped === lower) ||
        lower.startsWith(':') ||
        SEND_DEFAULT_HEADERS.some(([own, sent]) => own === lower && sent === value)
    );
}

/** A Basic header the namer left readable: its pair is what the auth of a request holds. */
function basicAuthOf([name, value]: Header): AuthConfig | undefined {
    const pair = /^Basic ([^:]*):(.*)$/su.exec(value);

    if (name.toLowerCase() !== 'authorization' || pair === null) {
        return undefined;
    }

    return { type: 'basic', username: pair[1] ?? '', password: pair[2] ?? '' };
}

/** One pair of the query as the url wrote it. */
function lineOf(pair: string): RequestLine {
    const cut = pair.indexOf('=');

    return cut < 0
        ? { key: pair, value: '', enabled: true, bare: true }
        : { key: pair.slice(0, cut), value: pair.slice(cut + 1), enabled: true };
}

/** Where it went: the url, its query as rows, the headers somebody chose and the auth. */
function addressOf(url: string, headers: readonly Header[], body: RequestBody): Address {
    const [written = ''] = url.split('#', 1);
    const cut = written.indexOf('?');
    const [base, query] = cut < 0 ? [written, ''] : [written.slice(0, cut), written.slice(cut + 1)];
    const basic = headers.find((header) => basicAuthOf(header) !== undefined);
    const chosen = headers.filter((header) => header !== basic && !laidBySend(header, body));

    return {
        // An item cannot be nameless; the window names it as it opens it.
        name: 'Sent',
        url: base,
        query: query
            .split('&')
            .filter((pair) => pair !== '')
            .map(lineOf),
        headers: chosen.map(([key, value]) => ({ key, value, enabled: true })),
        pathParams: [],
        examples: [],
        settings: {},
        // What it sent is all it sent: with no auth of its own it would inherit one.
        auth: (basic === undefined ? undefined : basicAuthOf(basic)) ?? { type: 'none' },
    };
}

/** The operation a body of GraphQL says, when it reads as one. */
function graphqlOf(body: RequestBody): GraphqlBlock | undefined {
    if (body.type !== 'json') {
        return undefined;
    }

    try {
        const sent = JSON.parse(body.content) as Record<string, unknown>;
        const { variables } = sent;

        return graphqlBlockSchema.parse({
            ...sent,
            variables: variables === undefined ? '' : JSON.stringify(variables, null, 4),
        });
    } catch {
        return undefined;
    }
}

/**
 * A remembered send as a request nobody saved yet. The secrets of the environment it used are
 * written as the names of their variables; any other hidden value leaves this process hidden.
 */
export async function historyDraftOf(
    place: EnvironmentPlace,
    entry: HistoryEntry,
): Promise<HistoryDraft> {
    const { request } = entry;
    const scope = await environmentScope(place, entry.workspaceId, entry.environmentId, null);
    const named = secretNamer(namedSecretsOf({ scope, script: {} }));
    const { body, files } = await draftBodyOf(place.root, request, named);
    const headers = request.headers.map((header) => namedHeader(header, named));
    const operation = request.graphql === undefined ? undefined : graphqlOf(body);
    const item: SendableItem =
        operation === undefined
            ? {
                  kind: REQUEST_ITEM_KIND,
                  ...addressOf(named(request.url), headers, body),
                  method: request.method,
                  body,
              }
            : {
                  kind: GRAPHQL_REQUEST_ITEM_KIND,
                  ...addressOf(named(request.url), headers, body),
                  graphql: operation,
              };

    return { item, files };
}
