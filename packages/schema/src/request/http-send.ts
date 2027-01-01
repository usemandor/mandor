import type { CollectionItem } from '../collection/collection-item.js';
import type { GraphqlRequestItem } from './graphql-request-item.js';
import type { GrpcRequestItem } from './grpc-request-item.js';
import { parseSendableItem } from './parse-sendable-item.js';
import type { RequestExample } from './request-example.js';
import type { RequestItem } from './request-item.js';
import type { SendableBody } from './sendable-body.js';
import type { SendableItem, SendableKind, SendableOf } from './sendable-item.js';

/**
 * A request as it leaves over HTTP, whatever kind of item it was: nothing below asks the kind. The
 * formats that keep GraphQL as a body read and write a request in this shape too.
 */
export type HttpSend = RequestItem<SendableBody>;

/** A copy of the record without the keys named: those that say how it is kept, not what leaves. */
function without<T extends object, K extends keyof T>(record: T, keys: readonly K[]): Omit<T, K> {
    const copy = { ...record };

    for (const key of keys) {
        Reflect.deleteProperty(copy, key);
    }

    return copy;
}

/** An example of a GraphQL request changes its operation, which is the body it leaves with. */
function sentExample(example: RequestExample): RequestExample<SendableBody> {
    const graphql = example.request?.graphql;

    if (example.request === undefined || graphql === undefined) {
        return example;
    }

    return {
        ...example,
        request: {
            ...without(example.request, ['graphql']),
            body: { type: 'graphql', ...graphql },
        },
    };
}

function sentGraphql(item: GraphqlRequestItem): HttpSend {
    return {
        ...without(item, ['graphql', 'schema']),
        method: 'POST',
        body: { type: 'graphql', ...item.graphql },
        examples: item.examples.map(sentExample),
    };
}

/** An example of a gRPC request changes its call, which is the body it leaves with. */
function sentCallExample(example: RequestExample): RequestExample<SendableBody> {
    const grpc = example.request?.grpc;

    if (example.request === undefined || grpc === undefined) {
        return example;
    }

    return {
        ...example,
        request: {
            ...without(example.request, ['grpc']),
            body: { type: 'grpc', ...grpc },
        },
    };
}

/** A gRPC call is a POST of HTTP/2 whatever the method it names. */
function sentGrpc(item: GrpcRequestItem): HttpSend {
    return {
        ...without(item, ['grpc']),
        method: 'POST',
        body: { type: 'grpc', ...item.grpc },
        examples: item.examples.map(sentCallExample),
    };
}

/** How each kind of item leaves over HTTP. */
const HTTP_SEND_OF: { [K in SendableKind]: (item: SendableOf<K>) => HttpSend } = {
    request: (item) => without(item, ['kind']),
    graphql: (item) => sentGraphql(without(item, ['kind'])),
    grpc: (item) => sentGrpc(without(item, ['kind'])),
};

function sendOfKind<K extends SendableKind>(item: SendableOf<K>): HttpSend {
    return HTTP_SEND_OF[item.kind](item);
}

/**
 * The HTTP request an item of the collection leaves as: a request of HTTP as it is, a GraphQL
 * request as a POST whose body is its operation and a gRPC one as a POST whose body is its call,
 * their examples changing that body. The schema a GraphQL request names stays behind: it only
 * feeds the editor.
 */
export function httpSendOf(item: SendableItem): HttpSend {
    return sendOfKind(item);
}

/** Whether an item of this kind leaves over HTTP: a request of HTTP, GraphQL or gRPC. */
export function isSentOverHttp(kind: string): boolean {
    return Object.hasOwn(HTTP_SEND_OF, kind);
}

/**
 * The HTTP request an item of the collection leaves as, read off its file: an old request with a
 * GraphQL body reads as the GraphQL request it is. A kind that is not sent over HTTP is refused.
 */
export function parseHttpSend(item: CollectionItem): HttpSend {
    return httpSendOf(parseSendableItem(item));
}
