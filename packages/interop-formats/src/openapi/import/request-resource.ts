import {
    authNamed,
    colonPathOfBraces,
    degradation,
    type Degradation,
    fingerprintOf,
    type ImportResource,
    type InteropHttpOperation,
    type InteropOperation,
    type InteropResponseExample,
    type InteropSecurityScheme,
    type InteropServer,
    givenNameOf,
    NAME_BESIDE,
    readableBracedPath,
    summaryOfName,
} from '@mandor/interop-core';
import { type AuthConfig, type HttpSend, requestItemBody } from '@mandor/schema';

import { requestBodyTypeOf } from './request-body-of.js';
import { headersOfRequest } from './request-content-type.js';
import { requestRowsOf, type RequestRows } from './request-rows.js';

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
    /** The auth of an operation that asks for no credential. */
    publicAuth: AuthConfig | undefined;
    /** What the document asks of every operation that says nothing: a request owns it when no workspace holds it. */
    defaultSecurity: string[];
    /** What the url of the request starts with, before its path. */
    base: string;
    /** What it starts with for an operation with a server of its own. */
    ownBase: (server: InteropServer) => string;
};

/** An answer of the operation as the request keeps it: a shared one is its name and no more. */
function asEntry(response: Omit<InteropResponseExample, 'madeUp'>): HttpSend['examples'][number] {
    const { shared } = response;

    return shared === undefined
        ? response
        : { name: shared, $ref: shared, status: '', contentType: '', body: '' };
}

/** The answers as the request keeps them, and the places whose value the document does not show. */
function answersOf({ requestBody, responses }: InteropHttpOperation) {
    const places = requestBody?.madeUp ? ['body'] : [];
    const examples = responses.map(({ madeUp, ...response }) => {
        if (madeUp) {
            places.push(`${response.status} ${response.name}`);
        }

        return asEntry(response);
    });

    return { examples, standIns: places.length === 0 ? {} : { madeUp: places } };
}

/**
 * One operation as a request of the collection. The url is the path of the document in the
 * notation of Mandor, `:petId` where it writes `{petId}`, behind the base the scope gives it; the
 * body, the schema and the
 * responses of the document ride in the request. What the operation said that no field claimed
 * rides as loose keys of the item, which keeps what Mandor does not understand. The first tag
 * opened the folder the request hangs from; the others stay on the request.
 */
export function requestResourceOf(
    operation: InteropOperation,
    http: InteropHttpOperation,
    context: RequestContext,
): ImportResource {
    const readable = readableBracedPath(http.path, namesOfPath(http));
    const path = colonPathOfBraces(readable.url);
    const declared = requestRowsOf(renamedPathParameters(http, readable.named));
    const rows = rowsInPath(declared, path);
    const { body, degradations } = requestBodyTypeOf(http.requestBody);
    const security = authOfOperation(http.security, context);
    const own = http.servers?.[0];
    const base = own === undefined ? context.base : context.ownBase(own);
    const name = givenNameOf(operation);
    const { examples, standIns } = answersOf(http);
    const request: HttpSend = {
        name,
        method: http.method,
        url: `${base}${path}`,
        ...rows,
        headers: headersOfRequest(rows.headers, body, http.requestBody),
        body,
        bodySchema: http.requestBody?.schema,
        bodyRequired: optionalBody(body.type, http.requestBody),
        examples,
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
        degradations: [
            ...degradations,
            ...security.degradations,
            ...partsAsVariables(path, declared.pathParams),
        ],
        ...standIns,
    };
}

function namesOfPath({ parameters }: InteropHttpOperation): string[] {
    return parameters.filter((each) => each.in === 'path').map(({ name }) => name);
}

/** The parameters of the operation, those of its path under the name the url writes them with. */
function renamedPathParameters(
    { parameters }: InteropHttpOperation,
    named: (name: string) => string,
): InteropHttpOperation['parameters'] {
    return parameters.map((each) => {
        if (each.in !== 'path') {
            return each;
        }

        return { ...each, name: named(each.name) };
    });
}

/** A name the path only writes inside a segment is a variable there, and has no row of the path. */
function rowsInPath(rows: RequestRows, path: string): RequestRows {
    const segments = path.split('/');

    return {
        ...rows,
        pathParams: rows.pathParams.filter(
            ({ key }) => segments.includes(`:${key}`) || !path.includes(`{{${key}}}`),
        ),
    };
}

/**
 * What a person is told of each name the document wrote inside a segment, which entered as a
 * variable: with the value the document gave it, which no row of the path keeps.
 */
function partsAsVariables(path: string, declared: RequestRows['pathParams']): Degradation[] {
    const names = new Set(
        Array.from(path.matchAll(/\{\{([^{}]+)\}\}/g), ([, name]) => String(name)),
    );

    return [...names].map((name) => {
        const written = { braced: `{${name}}`, variable: `{{${name}}}` };
        const value = declared.find(({ key }) => key === name)?.value ?? '';

        return value === ''
            ? degradation('pathPartAsVariable', written)
            : degradation('pathPartAsVariableValued', { ...written, value });
    });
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
 * The auth an operation asks for, the document's when it says none of its own. A request inherits
 * only where the workspace file carries that very scheme; one Mandor cannot hold must not borrow
 * another.
 */
function authOfOperation(asked: string[] | null, context: RequestContext): OperationAuth {
    const [name] = asked ?? context.defaultSecurity;
    const workspace = context.workspaceScheme;

    if (name === undefined) {
        const auth: AuthConfig | undefined = asked === null ? context.publicAuth : { type: 'none' };

        return { auth, degradations: [] };
    }

    if (workspace !== undefined && (asked === null || name === workspace)) {
        return { auth: undefined, degradations: [] };
    }

    const mapping = authNamed(name, context.security);

    return 'auth' in mapping
        ? { auth: mapping.auth, degradations: [] }
        : { auth: { type: 'none' }, degradations: [mapping.reason] };
}

function looseExtras(extras: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(extras).filter(([key]) => !ENVELOPE_KEYS.has(key)));
}

function definedOnly(record: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
}
