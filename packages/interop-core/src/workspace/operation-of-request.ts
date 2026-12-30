import {
    answeredExamples,
    type AuthConfig,
    type CollectionItem,
    type ConcreteAuth,
    parseHttpSend,
    type HttpSend,
} from '@mandor/schema';

import { bracedPathOf } from '../export/braced-path-of.js';
import type { InteropOperation, InteropServer } from '../ir/interop-document.js';
import { irEqual } from '../ir/ir-equal.js';
import { requestBodyOf } from './body-of-request.js';
import { NAME_BESIDE } from './operation-of-item.js';
import { parametersOf } from './parameters-of-request.js';
import { splitUrl } from './split-url.js';
import { summaryOfName } from './summary-of-name.js';
import { withoutFiles } from './without-files.js';

/** What one operation needs to name its security: the schemes of the chain and the default. */
export type RequestSecurity = {
    nameOf: (auth: ConcreteAuth) => string | null;
    defaultSecurity: string[];
};

/** The folder the operation hangs from: the tag its requests carry and the auth they inherit. */
export type RequestFolder = { name: string; auth?: ConcreteAuth | undefined };

/**
 * The body keys this turn claims for typed fields: the envelope's own — kind, name, tags,
 * origin —, every field of the request model, those only a GraphQL request has (its operation
 * and its schema) and the scripts, and the auth the file carries beside them. Everything else
 * the body holds stays loose and rides back as extras, which is what makes a key the import
 * kept come out again: a key of the model never does, no document has a place for it.
 */
const CLAIMED_REQUEST_KEYS = new Set([
    'kind',
    'name',
    'tags',
    'origin',
    'method',
    'url',
    'query',
    'headers',
    'pathParams',
    'body',
    'bodySchema',
    'bodyRequired',
    'examples',
    'responseSchemas',
    'settings',
    'description',
    'auth',
    'graphql',
    'schema',
    'scripts',
    'summary',
]);

/**
 * One request of the collection as the operation it sends, under the channel its path names. The
 * item is read whole — a body that no longer parses throws, and the export answers the way it
 * answers a file it cannot read. What the request keeps that the document said rides back; what
 * it never kept, nobody invents.
 */
export function operationOfRequest(
    item: CollectionItem,
    folder: RequestFolder | null,
    security: RequestSecurity,
    servers?: InteropServer[],
): InteropOperation {
    const request = withoutFiles(parseHttpSend(item));
    const { path: written, pathVariables } = splitUrl(request.url);
    const path = bracedPathOf(written, request.pathParams);
    const method = request.method.toUpperCase();

    return {
        name: item.name,
        channel: path,
        direction: 'outgoing',
        message: undefined,
        // The HTTP part owns the security: null inherits, an empty list asks for none, a name
        // asks for the scheme it names.
        security: [],
        http: {
            method,
            path,
            summary: writtenSummary(item) ?? summaryOfName(item.name, method, path),
            description: request.description,
            // The folder goes first: it is the tag that opens it again on the way back in.
            tags: onceEach([...(folder === null ? [] : [folder.name]), ...item.tags]),
            parameters: parametersOf(request, pathVariables),
            requestBody: requestBodyOf(request),
            responses: answeredExamples(request.examples).map((example) => ({
                name: example.name,
                status: example.status,
                contentType: example.contentType,
                body: example.body,
                ...(example.description !== undefined && { description: example.description }),
                ...(example.responseDescription !== undefined && {
                    responseDescription: example.responseDescription,
                }),
                ...(example.headers !== undefined && { headers: example.headers }),
                ...(example.schema !== undefined && { schema: example.schema }),
                ...(example.$ref !== undefined && { shared: example.$ref }),
            })),
            security: securityOf(request, folder, security),
            ...(servers === undefined ? {} : { servers }),
        },
        // The model numbers the name to tell operations apart; this one is the person's.
        extras: { ...extrasOf(item), [NAME_BESIDE]: item.name },
    };
}

/** The summary the request keeps of its own, when it says something. */
function writtenSummary({ body }: CollectionItem): string | undefined {
    const summary = body['summary'];

    return typeof summary === 'string' && summary.trim() !== '' ? summary : undefined;
}

/**
 * Each tag once, however its capitals are written: whoever reads the document would see two groups
 * of one name. The first spelling stays, so the folder's wins.
 */
function onceEach(tags: readonly string[]): string[] {
    const lower = tags.map((tag) => tag.toLowerCase());

    return tags.filter((_tag, at) => lower.indexOf(lower[at] ?? '') === at);
}

/**
 * The schemes an auth asks for. One that decides against auth asks for none, and so does one whose
 * shape no scheme of the document speaks: saying nothing would ask for the document's own.
 */
function schemesAskedBy(own: ConcreteAuth, security: RequestSecurity): string[] {
    if (own.type === 'none') {
        return [];
    }

    const name = security.nameOf(own);

    return name === null ? [] : [name];
}

/**
 * The chain the item answers to: its own auth, else the one its folders speak, else inherit.
 * An empty list is no auth at all; the default of the document says itself, so an operation
 * that repeats it says nothing.
 */
function securityOf(
    request: HttpSend,
    folder: RequestFolder | null,
    security: RequestSecurity,
): string[] | null {
    // A request that asks for no auth says so, even where that is what it would get anyway.
    if (concreteOf(request.auth)?.type === 'none') {
        return [];
    }

    const own = concreteOf(request.auth) ?? concreteOf(folder?.auth);

    if (own === null) {
        return null;
    }

    const result = schemesAskedBy(own, security);

    return irEqual(result, security.defaultSecurity) ? null : result;
}

/** The auth that decides at this level; absent and `{ inherit: true }` both defer. */
function concreteOf(auth: AuthConfig | undefined): ConcreteAuth | null {
    return auth === undefined || 'inherit' in auth ? null : auth;
}

function extrasOf(item: CollectionItem): Record<string, unknown> {
    const extras: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(item.body)) {
        if (key !== '$ref' && !CLAIMED_REQUEST_KEYS.has(key)) {
            extras[key] = value;
        }
    }

    return extras;
}
