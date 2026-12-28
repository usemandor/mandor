import {
    asRecord,
    type ComponentModels,
    componentModels,
    listAt,
    recordAt,
    textAt,
    type InteropOperation,
} from '@mandor/interop-core';

import { unknownKeys } from '../document/unknown-keys.js';
import { HTTP_METHODS } from '../http-methods.js';
import { parametersOf } from './map-parameters.js';
import { followed } from '../document/followed.js';
import { asWritten } from './as-written.js';
import { requestBodyOf } from './map-request-body.js';
import { serversOf } from './map-servers.js';
import { componentResponsesOf } from './component-responses.js';
import { responsesOf } from './map-responses.js';
import { operationSecurityOf } from './map-security.js';
import { looseKeysOf, operationName, saysItsName } from '../document/operation-name.js';

/** What reading one operation needs: the document, followed and as written, and its models. */
type Context = {
    document: Record<string, unknown>;
    declared: Record<string, unknown>;
    calling: ComponentModels['calling'];
};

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
    writtenItem: Record<string, unknown>;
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
        const writtenItem = writtenPath(declared, path);

        return Object.entries(node)
            .filter(([key]) => HTTP_METHODS.includes(key))
            .map(([key, operation]) => ({
                where: { method: key.toUpperCase(), path },
                item: node,
                operation: asRecord(operation),
                written: recordAt(writtenItem, key),
                writtenItem,
                name: '',
            }));
    });

    named(found);

    const { calling } = componentModels(declared);

    return found.map((each) => operationOf(each, { document, declared, calling }));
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

/** A path item as the document wrote it, its own reference followed and no other. */
function writtenPath(declared: Record<string, unknown>, path: string): Record<string, unknown> {
    return followed(recordAt(recordAt(declared, 'paths'), path), declared);
}

function operationOf(
    { where, item, operation, written, writtenItem, name }: Found,
    { document, declared, calling }: Context,
): HttpOperation {
    const servers = serversOf(operation);
    const commonResponses = componentResponsesOf(written);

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
            parameters: parametersOf(item, operation, declared, {
                item: writtenItem,
                operation: written,
                calling,
            }),
            requestBody: requestBodyOf(
                operation,
                document,
                asWritten(written['requestBody'], declared, calling),
            ),
            responses: responsesOf(operation, document, (key) =>
                asWritten(recordAt(written, 'responses')[key], declared, calling),
            ),
            ...(commonResponses !== undefined && { commonResponses }),
            security: operationSecurityOf(operation),
            ...(servers.length === 0 ? {} : { servers }),
        },
        extras: looseKeysOf(unknownKeys(operation, KNOWN), where),
    };
}
