import { NAME_BESIDE, type InteropOperation } from '@mandor/interop-core';

import { asRecord, listAt, recordAt, textAt } from '../document/node-access.js';
import { unknownKeys } from '../document/unknown-keys.js';
import { HTTP_METHODS } from '../http-methods.js';
import { parametersOf } from './map-parameters.js';
import { followed } from '../document/followed.js';
import { namedSchemaText } from './named-schemas.js';
import { requestBodyOf } from './map-request-body.js';
import { serversOf } from './map-servers.js';
import { responsesOf } from './map-responses.js';
import { operationSecurityOf } from './map-security.js';
import { looseKeysOf, operationName } from '../document/operation-name.js';

/** What reading one operation needs: the document, followed and as written, and the names taken. */
type Context = {
    document: Record<string, unknown>;
    declared: Record<string, unknown>;
    written: Record<string, unknown>;
    taken: Set<string>;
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
    NAME_BESIDE,
];

/**
 * One operation per path and method, told from Mandor's side: everything is outgoing, because an
 * HTTP document describes what the client sends. What a request needs beyond a message — method,
 * path, parameters, body — travels in `http`.
 */
export function operationsOf(
    document: Record<string, unknown>,
    declared: Record<string, unknown> = {},
): InteropOperation[] {
    const taken = new Set<string>();

    return Object.entries(recordAt(document, 'paths')).flatMap(([path, item]) => {
        const node = asRecord(item);

        return Object.entries(node)
            .filter(([key]) => HTTP_METHODS.includes(key))
            .map(([key, operation]) =>
                operationOf({ method: key.toUpperCase(), path }, node, asRecord(operation), {
                    document,
                    declared,
                    written: writtenOperation(declared, path, key),
                    taken,
                }),
            );
    });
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
    where: { method: string; path: string },
    item: Record<string, unknown>,
    operation: Record<string, unknown>,
    context: Context,
): InteropOperation {
    const servers = serversOf(operation);

    return {
        name: operationName(operation, where, context.taken),
        channel: where.path,
        direction: 'outgoing',
        security: [],
        http: {
            ...where,
            summary: textAt(operation, 'summary'),
            description: textAt(operation, 'description'),
            tags: listAt(operation, 'tags').filter((tag): tag is string => typeof tag === 'string'),
            parameters: parametersOf(item, operation),
            requestBody: requestBodyOf(operation, context.document, (type) =>
                namedSchemaText(context.written['requestBody'], type, context.declared),
            ),
            responses: responsesOf(operation, context.document, (key, type) =>
                namedSchemaText(
                    recordAt(context.written, 'responses')[key],
                    type,
                    context.declared,
                ),
            ),
            security: operationSecurityOf(operation),
            ...(servers.length === 0 ? {} : { servers }),
        },
        extras: looseKeysOf(unknownKeys(operation, KNOWN), where),
    };
}
