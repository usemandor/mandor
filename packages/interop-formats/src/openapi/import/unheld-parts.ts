import {
    asRecord,
    listAt,
    recordAt,
    textAt,
    degradation,
    type Degradation,
    type DegradationCode,
} from '@mandor/interop-core';

import { DOCUMENT_VERSION } from '../export/interop-to-document.js';
import { CONTENT_TYPE, SET_COOKIE } from '../export/response-headers.js';
import { HTTP_METHODS } from '../http-methods.js';
import type { HttpOperation } from './map-operations.js';
import { takenTypeOf } from './map-request-body.js';
import { securityNamesOf } from './map-security.js';

/** How many of one class are named: the count and what is left over say the rest. */
const NAMED_AT_MOST = 10;

/** What an import calls each operation: its name and where it is. */
type Named = readonly { name: string; http: Pick<HttpOperation['http'], 'method' | 'path'> }[];

/** An operation of the document, under the name the person finds it by. */
type Operation = { name: string; node: Record<string, unknown> };

/** What the losses are read from: the operations, and every place a parameter is written. */
type Read = {
    operations: Operation[];
    parameterOwners: Operation[];
    security: string[];
};

/**
 * What a document says that a workspace has no place for, one note for each class: how many it
 * is, and which they are and where. A person reads it once, however many operations say it.
 */
export function unheldPartsOf(document: Record<string, unknown>, named: Named = []): Degradation[] {
    const read = readOf(document, named);
    const lost = LOST.flatMap(([code, lossesOf]) => noteOf(code, lossesOf(read)));

    return [...versionNotes(document), ...lost];
}

function noteOf(code: DegradationCode, losses: readonly string[]): Degradation[] {
    if (losses.length === 0) {
        return [];
    }

    const more = losses.length - NAMED_AT_MOST;

    return [
        degradation(code, {
            count: String(losses.length),
            named: losses.slice(0, NAMED_AT_MOST).join('; '),
            ...(more > 0 ? { more: String(more) } : {}),
        }),
    ];
}

/** An export writes its own version where the workspace keeps none, so that one is not lost. */
function versionNotes(document: Record<string, unknown>): Degradation[] {
    const version = textAt(recordAt(document, 'info'), 'version') ?? DOCUMENT_VERSION;

    return version === DOCUMENT_VERSION ? [] : [degradation('documentVersionDropped', { version })];
}

const LOST: readonly (readonly [DegradationCode, (read: Read) => string[]])[] = [
    ['bodyTypesDropped', ({ operations }) => operations.flatMap(typesLeft)],
    ['bodyDescriptionDropped', describedBodies],
    ['securitiesDropped', securitiesLeft],
    ['parameterDeprecationDropped', deprecatedParameters],
    ['responseHeaderDetailsDropped', detailedHeaders],
    ['linksDropped', responseLinks],
];

function readOf(document: Record<string, unknown>, named: Named): Read {
    const names = new Map<string, string>(
        named.map(({ name, http }) => [`${http.method} ${http.path}`, name] as const),
    );
    const paths = Object.entries(recordAt(document, 'paths')).map(
        ([path, item]) => [path, asRecord(item)] as const,
    );
    const operations = paths.flatMap(([path, item]) =>
        Object.entries(item)
            .filter(([key]) => HTTP_METHODS.includes(key))
            .map(([key, node]) => {
                const route = `${key.toUpperCase()} ${path}`;

                return { name: names.get(route) ?? route, node: asRecord(node) };
            }),
    );
    const shared = paths.map(([path, node]) => ({ name: path, node }));

    return {
        operations,
        parameterOwners: [...shared, ...operations],
        security: securityNamesOf(document['security']),
    };
}

/** The types of body an operation takes beside the one its item starts with. */
function typesLeft({ name, node }: Operation): string[] {
    const types = Object.keys(recordAt(recordAt(node, 'requestBody'), 'content'));
    const taken = takenTypeOf(types);
    const left = types.filter((type) => type !== taken);

    return left.length === 0 ? [] : [`${name}: ${left.join(', ')}`];
}

function describedBodies({ operations }: Read): string[] {
    return operations
        .filter(({ node }) => (textAt(recordAt(node, 'requestBody'), 'description') ?? '') !== '')
        .map(({ name }) => name);
}

function securitiesLeft({ operations, security }: Read): string[] {
    return operations.flatMap(({ name, node }) => {
        const asked = 'security' in node ? securityNamesOf(node['security']) : security;
        const left = asked.slice(1);

        return left.length === 0 ? [] : [`${name}: ${left.join(', ')}`];
    });
}

function deprecatedParameters({ parameterOwners }: Read): string[] {
    return parameterOwners.flatMap(({ name, node }) =>
        listAt(node, 'parameters')
            .map(asRecord)
            .filter((parameter) => parameter['deprecated'] === true)
            .map((parameter) => `${name}: ${String(parameter['name'])}`),
    );
}

/** Each thing of `field` in each answer of each operation, as `operation: thing (status)`. */
function ofResponses(
    { operations }: Read,
    field: string,
    lost: (name: string, value: Record<string, unknown>) => boolean,
): string[] {
    return operations.flatMap(({ name, node }) =>
        Object.entries(recordAt(node, 'responses')).flatMap(([status, response]) =>
            Object.entries(recordAt(asRecord(response), field))
                .filter(([key, value]) => lost(key, asRecord(value)))
                .map(([key]) => `${name}: ${key} (${status})`),
        ),
    );
}

/** A response header keeps its name and its value: neither a type other than text nor a word. */
function detailedHeaders(read: Read): string[] {
    return ofResponses(read, 'headers', (name, header) => isDetailed(name.toLowerCase(), header));
}

function isDetailed(name: string, header: Record<string, unknown>): boolean {
    const plain = name === SET_COOKIE ? ['array', 'string'] : ['string'];
    const type = recordAt(header, 'schema')['type'];
    const typed = typeof type === 'string' && !plain.includes(type);

    return name !== CONTENT_TYPE && (typed || (textAt(header, 'description') ?? '') !== '');
}

function responseLinks(read: Read): string[] {
    return ofResponses(read, 'links', () => true);
}
