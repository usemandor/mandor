import {
    bodyAccept,
    bodyContentType,
    SEND_DEFAULT_HEADERS,
    type AuthChainLevel,
    type InheritedHeader,
    type RequestLine,
    type SendableItem,
    type SendableBody,
    type SendableKind,
    type SendableOf,
} from '@mandor/schema';
import { authHeaderLines, effectiveAuth } from '@mandor/vars';

/** Why a row the app lays on the headers is there. */
type HeaderAutoKind = 'auth' | 'bodyAccept' | 'contentType' | 'default' | 'operation' | 'wire';

/** One row the app adds to the headers, said before the send: what goes out either way. */
export type HeaderAutoLine = {
    id: string;
    kind: HeaderAutoKind;
    name: string;
    value: string;
    calculated?: boolean | undefined;
    /** The row of the table that takes it over: the written one wins, this one stays home. */
    overriddenBy?: string | undefined;
};

/** The type of the body that leaves, and why each header it implies is there. */
type SentBody = {
    acceptBy: HeaderAutoKind;
    contentTypeBy: HeaderAutoKind;
    type: SendableBody['type'];
};

/** What one kind of request adds after its auth, given the names the person wrote. */
type AddedLines<K extends SendableKind> = (
    item: SendableOf<K>,
    written: readonly RequestLine[],
) => HeaderAutoLine[];

/**
 * The Body tab decides the body of a request of HTTP; the operation decides that of a GraphQL
 * request, which always leaves as json and asks for a GraphQL response back. A gRPC call adds
 * nothing: what frames it is the protocol's, and no row of the person takes it over.
 */
const ADDED_LINES: { [K in SendableKind]: AddedLines<K> } = {
    graphql: (_item, written) =>
        httpLinesOf(
            { acceptBy: 'operation', contentTypeBy: 'operation', type: 'graphql' },
            written,
        ),
    grpc: () => [],
    request: (item, written) =>
        httpLinesOf(
            { acceptBy: 'bodyAccept', contentTypeBy: 'contentType', type: item.body.type },
            written,
        ),
};

function addedLinesOf<K extends SendableKind>(
    item: SendableOf<K>,
    written: readonly RequestLine[],
): HeaderAutoLine[] {
    const added: AddedLines<K> = ADDED_LINES[item.kind];

    return added(item, written);
}

/** What a send over HTTP lays by itself: what its body implies, the defaults and the wire. */
function httpLinesOf(sent: SentBody, written: readonly RequestLine[]): HeaderAutoLine[] {
    return [
        ...bodyLinesOf(sent, written),
        ...defaultLinesOf(sent, written),
        ...wireLinesOf(sent, written),
    ];
}

/** The key the user wrote for a header, matched without case: what they typed is what shows. */
function writtenNameOf(headers: readonly RequestLine[], name: string): string | undefined {
    return headers.find((line) => line.enabled && line.key.toLowerCase() === name.toLowerCase())
        ?.key;
}

function authLinesOf(
    request: SendableItem,
    chain: readonly AuthChainLevel[],
    written: readonly RequestLine[],
): HeaderAutoLine[] {
    const effective = effectiveAuth([request.auth, ...chain.map((level) => level.auth)]);

    return authHeaderLines(effective.auth).map((header) => ({
        calculated: header.calculated,
        id: `auth:${header.name.toLowerCase()}`,
        kind: 'auth',
        name: header.name,
        overriddenBy: writtenNameOf(written, header.name),
        value: header.value ?? '',
    }));
}

/** The content type and the accept the body implies, each said by the tab that decides it. */
function bodyLinesOf(sent: SentBody, written: readonly RequestLine[]): HeaderAutoLine[] {
    const implied: [string, string, HeaderAutoKind, string | null][] = [
        ['content-type', 'Content-Type', sent.contentTypeBy, bodyContentType(sent)],
        ['accept', 'Accept', sent.acceptBy, bodyAccept(sent)],
    ];

    return implied.flatMap(([id, name, kind, value]) =>
        value === null ? [] : [{ id, kind, name, overriddenBy: writtenNameOf(written, id), value }],
    );
}

/** The defaults a solid send lays; one the body already decided stays home. */
function defaultLinesOf(sent: SentBody, written: readonly RequestLine[]): HeaderAutoLine[] {
    const decided = bodyAccept(sent) === null ? [] : ['accept'];

    return SEND_DEFAULT_HEADERS.filter(([name]) => !decided.includes(name)).map(
        ([name, value]) => ({
            id: `default:${name}`,
            kind: 'default',
            name,
            overriddenBy: writtenNameOf(written, name),
            value,
        }),
    );
}

/**
 * The ones the layer that dials computes: where it dials to, how many bytes the body weighs —
 * a body that carries no bytes weighs nothing, no length said — and the connection it keeps.
 */
function wireLinesOf(sent: SentBody, written: readonly RequestLine[]): HeaderAutoLine[] {
    return wireNamesOf(sent).map(([id, name]) => ({
        calculated: true,
        id,
        kind: 'wire',
        name,
        overriddenBy: writtenNameOf(written, id),
        value: '',
    }));
}

/** A body that carries no bytes weighs nothing: no length is said for it. */
function wireNamesOf(sent: SentBody): readonly (readonly [string, string])[] {
    if (sent.type === 'none') {
        return WIRE;
    }

    return WIRE_WITH_BODY;
}

const WIRE: readonly (readonly [string, string])[] = [
    ['host', 'Host'],
    ['connection', 'Connection'],
];

const WIRE_WITH_BODY: readonly (readonly [string, string])[] = [
    ['host', 'Host'],
    ['content-length', 'Content-Length'],
    ['connection', 'Connection'],
];

/**
 * The headers the request carries before the user's own, in the order they leave: the one its
 * effective auth produces — the chain of folders and workspace consulted like the send
 * consults it — the content type and accept its body implies, the defaults a solid send lays
 * when the user wrote none, and the ones the layer that dials computes. Said as
 * computed-on-send when only the send can work the value out. An inherited header that goes out
 * takes a row over the way a written one does; the written one is named first, because it wins.
 */
export function headerAutoLinesOf(
    request: SendableItem,
    chain: readonly AuthChainLevel[],
    inherited: readonly InheritedHeader[] = [],
): HeaderAutoLine[] {
    const written = [
        ...request.headers,
        ...inherited.filter((header) => header.overriddenBy === undefined).map(({ line }) => line),
    ];

    return [...authLinesOf(request, chain, written), ...addedLinesOf(request, written)];
}
