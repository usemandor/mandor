import {
    authNamed,
    type Degradation,
    fingerprintOf,
    type ImportResource,
    type InteropHttpOperation,
    type InteropOperation,
    type InteropSecurityScheme,
    type InteropServer,
    givenNameOf,
    NAME_BESIDE,
    summaryOfName,
} from '@mandor/interop-core';
import { type AuthConfig, type HttpSend, requestItemBody } from '@mandor/schema';

import { requestBodyTypeOf } from './request-body-of.js';
import { headersOfRequest } from './request-content-type.js';
import { requestRowsOf } from './request-rows.js';

// The envelope keys the collection owns. An operation key by one of these names would write over the
// envelope itself, so it is dropped from the loose keys instead of spread into the item; so is the
// name said beside, which is the item's own name already.
const ENVELOPE_KEYS = new Set(['kind', 'name', 'tags', 'origin', NAME_BESIDE]);

/** What the item needs to know about the document around its operation. */
export type RequestContext = {
    sourceId: string;
    route: string;
    security: Record<string, InteropSecurityScheme>;
    /** The scheme the workspace file carries: a request that asks for it inherits it. */
    workspaceScheme: string | undefined;
    /** What the document asks of every operation that says nothing: a request owns it when no workspace holds it. */
    defaultSecurity: string[];
    /** What the url of the request starts with, before its path. */
    base: string;
    /** What it starts with for an operation with a server of its own. */
    ownBase: (server: InteropServer) => string;
};

/**
 * One operation as a request of the collection. The url keeps the path as the document writes it,
 * `{petId}` and all, behind the base the scope gives it; the body, the schema and the
 * responses of the document ride in the request. What the operation said that no field claimed
 * rides as loose keys of the item, which keeps what Mandor does not understand. The first tag
 * opened the folder the request hangs from; the others stay on the request.
 */
export function requestResourceOf(
    operation: InteropOperation,
    http: InteropHttpOperation,
    context: RequestContext,
): ImportResource {
    const rows = requestRowsOf(http.parameters);
    const { body, degradations } = requestBodyTypeOf(http.requestBody);
    const security = authOfOperation(http.security, context);
    const own = http.servers?.[0];
    const base = own === undefined ? context.base : context.ownBase(own);
    const name = givenNameOf(operation);
    const request: HttpSend = {
        name,
        method: http.method,
        url: `${base}${http.path}`,
        ...rows,
        headers: headersOfRequest(rows.headers, body, http.requestBody),
        body,
        bodySchema: http.requestBody?.schema,
        bodyRequired: optionalBody(body.type, http.requestBody),
        examples: http.responses,
        settings: {},
        description: http.description,
    };
    const fields = {
        ...looseExtras(operation.extras),
        ...definedOnly({
            ...requestItemBody(request),
            summary: summaryApart(name, http),
            auth: security.auth,
            tags: tagsAfterFolder(http.tags),
        }),
    };

    return {
        place: 'item',
        itemKind: 'request',
        route: context.route,
        name,
        fields,
        origin: {
            kind: 'openapi',
            sourceId: context.sourceId,
            fingerprint: fingerprintOf({ name, ...fields }),
            key: operationKey(operation, http),
        },
        degradations: [...degradations, ...security.degradations],
    };
}

/** A document that does not require the body it takes says so; one that does says nothing. */
function optionalBody(
    type: HttpSend['body']['type'],
    body: InteropHttpOperation['requestBody'],
): false | undefined {
    return type !== 'none' && body?.required === false ? false : undefined;
}

/**
 * What the document calls the operation, which holds when its summary changes: its `operationId`
 * when it carries one that says something, else its method and its path as the document writes
 * them. Hashing leaves it out: a key says which operation this is, not what it says.
 */
function operationKey(operation: InteropOperation, http: InteropHttpOperation): string {
    const id = operation.extras['operationId'];

    return typeof id === 'string' && id.trim() !== '' ? id.trim() : `${http.method} ${http.path}`;
}

/** The summary of the operation, kept only where the name of its request would not say it again. */
function summaryApart(name: string, http: InteropHttpOperation): string | undefined {
    const summary = http.summary?.trim();

    return summary === summaryOfName(name, http.method, http.path) ? undefined : summary;
}

function tagsAfterFolder(tags: readonly string[]): string[] | undefined {
    const left = tags.filter((tag) => tag.trim() !== '').slice(1);

    return left.length === 0 ? undefined : left;
}

type OperationAuth = { auth: AuthConfig | undefined; degradations: Degradation[] };

/**
 * Null inherits what the workspace carries, or takes the default of the document when there is
 * no workspace file to carry it; so does the scheme the workspace carries. An empty list is no
 * auth at all; any other scheme is the request's own.
 */
function authOfOperation(asked: string[] | null, context: RequestContext): OperationAuth {
    const named = asked ?? (context.workspaceScheme === undefined ? context.defaultSecurity : []);
    const name = named[0];

    if (
        (asked === null && name === undefined) ||
        (named.length > 0 && name === context.workspaceScheme)
    ) {
        return { auth: undefined, degradations: [] };
    }

    if (name === undefined) {
        return { auth: { type: 'none' }, degradations: [] };
    }

    const mapping = authNamed(name, context.security);

    return 'auth' in mapping
        ? { auth: mapping.auth, degradations: [] }
        : { auth: undefined, degradations: [mapping.reason] };
}

function looseExtras(extras: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(extras).filter(([key]) => !ENVELOPE_KEYS.has(key)));
}

function definedOnly(record: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
}
