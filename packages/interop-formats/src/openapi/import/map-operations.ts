import { asRecord, listAt, recordAt, textAt, type InteropOperation } from '@mandor/interop-core';

import { unknownKeys } from '../document/unknown-keys.js';
import { HTTP_METHODS } from '../http-methods.js';
import { parametersOf } from './map-parameters.js';
import { followed } from '../document/followed.js';
import { asWritten } from './as-written.js';
import { requestBodyOf } from './map-request-body.js';
import { serversOf } from './map-servers.js';
import { responsesOf } from './map-responses.js';
import { operationSecurityOf } from './map-security.js';
import { looseKeysOf, operationName, saysItsName } from '../document/operation-name.js';

/** What reading one operation needs: the document, followed and as written. */
type Context = { document: Record<string, unknown>; declared: Record<string, unknown> };

/** An operation read from the paths: it always says where it is. */
export type HttpOperation = InteropOperation & {
    http: NonNullable<InteropOperation['http']>;
};

/** One operation of the paths: where it is, the route item it hangs from, and itself. */
type Found = {
    where: { method: string; path: string };
    item: Record<string, unknown>;
    operation: Record<string, unknown>;
    written: Record<string, unknown>;
    name: string;
};

const KNOWN = [
    'summary',
    'description',
    'tags',
    'parameters',
    'requestBody',
    'responses',
    'security',
    'servers',
];

/**
 * One operation per path and method, told from Mandor's side: everything is outgoing, because an
 * HTTP document describes what the client sends. What a request needs beyond a message — method,
 * path, parameters, body — travels in `http`.
 */
export function operationsOf(
    document: Record<string, unknown>,
    declared: Record<string, unknown> = {},
): HttpOperation[] {
    const found = Object.entries(recordAt(document, 'paths')).flatMap(([path, item]) => {
        const node = asRecord(item);

        return Object.entries(node)
            .filter(([key]) => HTTP_METHODS.includes(key))
            .map(([key, operation]) => ({
                where: { method: key.toUpperCase(), path },
                item: node,
                operation: asRecord(operation),
                written: writtenOperation(declared, path, key),
                name: '',
            }));
    });

    named(found);

    return found.map((each) => operationOf(each, { document, declared }));
}

/**
 * Names each operation, one of each. Those that say no name beside choose first, so the number a
 * repeated name takes never stands in the way of what another one is called.
 */
function named(found: readonly Found[]): void {
    const taken = new Set<string>();
    const saidLast = found.toSorted(
        (one, other) => Number(saysItsName(one.operation)) - Number(saysItsName(other.operation)),
    );

    for (const each of saidLast) {
        each.name = operationName(each.operation, each.where, taken);
    }
}

/** The operation as the document wrote it, its references not followed. */
function writtenOperation(
    declared: Record<string, unknown>,
    path: string,
    method: string,
): Record<string, unknown> {
    const item = followed(recordAt(recordAt(declared, 'paths'), path), declared);

    return recordAt(item, method);
}

function operationOf(
    { where, item, operation, written, name }: Found,
    context: Context,
): HttpOperation {
    const servers = serversOf(operation);

    return {
        name,
        channel: where.path,
        direction: 'outgoing',
        security: [],
        http: {
            ...where,
            summary: textAt(operation, 'summary'),
            description: textAt(operation, 'description'),
            tags: listAt(operation, 'tags').filter((tag): tag is string => typeof tag === 'string'),
            parameters: parametersOf(item, operation, context.declared),
            requestBody: requestBodyOf(
                operation,
                context.document,
                asWritten(written['requestBody'], context.declared),
            ),
            responses: responsesOf(operation, context.document, (key) =>
                asWritten(recordAt(written, 'responses')[key], context.declared),
            ),
            security: operationSecurityOf(operation),
            ...(servers.length === 0 ? {} : { servers }),
        },
        extras: looseKeysOf(unknownKeys(operation, KNOWN), where),
    };
}
