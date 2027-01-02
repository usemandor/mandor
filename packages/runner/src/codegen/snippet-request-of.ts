import type { SnippetBody, SnippetRequest } from '@mandor/codegen';
import { compactQuery, graphqlPayload } from '@mandor/graphql';
import type { CodegenSnippet } from '@mandor/ipc';
import { bodyAccept, bodyContentType } from '@mandor/schema';
import { compactJson } from '@mandor/validate';

import type { ResolvedBody, ResolvedBodyOf } from '../request/request-templates.js';
import type { ResolvedRequest } from '../request/resolved-request.js';

/** The content type a snippet declares: the one the user wrote, or the one the body implies. */
function contentTypeOf(
    resolved: ResolvedRequest,
    body: ResolvedBodyOf<'graphql' | 'json' | 'text' | 'xml'>,
): string {
    const written = resolved.headers.find(([name]) => name.toLowerCase() === 'content-type');

    return written?.[1] ?? bodyContentType(body);
}

function noSnippetBody(): SnippetBody {
    return { type: 'none' };
}

function contentSnippet(
    body: ResolvedBodyOf<'text' | 'xml'>,
    resolved: ResolvedRequest,
): SnippetBody {
    return { type: 'text', contentType: contentTypeOf(resolved, body), text: body.content };
}

/**
 * A JSON body as a send puts it on the wire — the comments and the trailing commas of the editor
 * left behind — and on one line, so the code carries no break nor indent the server never reads.
 */
function jsonSnippet(body: ResolvedBodyOf<'json'>, resolved: ResolvedRequest): SnippetBody {
    const contentType = contentTypeOf(resolved, body);

    return { type: 'text', contentType, text: compactJson(body.content) };
}

/**
 * A GraphQL body as a send puts it on the wire, its query on one line the way a JSON body is: the
 * breaks and indents of the editor are nothing the server reads.
 */
function graphqlSnippet(body: ResolvedBodyOf<'graphql'>, resolved: ResolvedRequest): SnippetBody {
    return {
        type: 'text',
        contentType: contentTypeOf(resolved, body),
        text: graphqlPayload({ ...body, query: compactQuery(body.query) }),
    };
}

/** The message of a gRPC call, on one line; what else it says goes beside it. */
function grpcSnippet(body: ResolvedBodyOf<'grpc'>): SnippetBody {
    return { type: 'text', contentType: 'application/grpc', text: compactJson(body.message) };
}

function callOf(body: ResolvedBody): Pick<SnippetRequest, 'call'> {
    if (body.type !== 'grpc') {
        return {};
    }

    const { method, authority, deadlineMs, connectTimeoutMs, keepaliveMs, includeDefaults } = body;
    const call = { method, authority, deadlineMs, connectTimeoutMs, keepaliveMs, includeDefaults };

    return { call };
}

type FormField = ResolvedBodyOf<'form'>['fields'][number];

/** The names of the files chosen on this computer, by the id of their field. */
export type ChosenNames = ReadonlyMap<string, string>;

type FileRef = { local?: { id: string } | undefined };

function chosenName({ local }: FileRef, names: ChosenNames): string | undefined {
    return local === undefined ? undefined : names.get(local.id);
}

/** A field as a snippet writes it: a chosen file by its name, which is all there is to say. */
function snippetField(field: FormField, names: ChosenNames) {
    const { key, value, kind, contentType } = field;

    return { name: key, value: chosenName(field, names) ?? value, kind, contentType };
}

/** Each type of body as the library writes it. A file sent whole does not travel in a snippet. */
const SNIPPET_BODY_OF_TYPE: {
    [T in ResolvedBody['type']]: (
        body: ResolvedBodyOf<T>,
        resolved: ResolvedRequest,
        names: ChosenNames,
    ) => SnippetBody;
} = {
    binary: noSnippetBody,
    form: (body, _resolved, names) => ({
        type: 'form',
        fields: body.fields.map((field) => snippetField(field, names)),
    }),
    graphql: graphqlSnippet,
    grpc: grpcSnippet,
    json: jsonSnippet,
    none: noSnippetBody,
    text: contentSnippet,
    urlencoded: (body) => ({ type: 'urlencoded', fields: body.fields }),
    xml: contentSnippet,
};

function snippetBodyIn<T extends ResolvedBody['type']>(
    type: T,
    body: ResolvedBodyOf<T>,
    resolved: ResolvedRequest,
    names: ChosenNames,
): SnippetBody {
    return SNIPPET_BODY_OF_TYPE[type](body, resolved, names);
}

function bodyOf(resolved: ResolvedRequest, names: ChosenNames): SnippetBody {
    return snippetBodyIn(resolved.body.type, resolved.body, resolved, names);
}

/**
 * The headers of the request and the answer type its body implies when the user wrote none, as a
 * send adds it: a GraphQL snippet asks the server for the same answer the send does.
 */
function headersOf(resolved: ResolvedRequest): [string, string][] {
    const accept = bodyAccept(resolved.body);
    const written = resolved.headers.some(([name]) => name.toLowerCase() === 'accept');

    if (accept === null || written) {
        return [...resolved.headers];
    }

    return [...resolved.headers, ['Accept', accept]];
}

function leftOutFileOf(body: ResolvedBody, names: ChosenNames): string | null {
    if (body.type !== 'binary') {
        return null;
    }

    const written = body.file === '' ? null : body.file;

    return chosenName(body, names) ?? written;
}

type SnippetOfRequest = { request: SnippetRequest } & Omit<CodegenSnippet, 'code'>;

/**
 * The request of the window as a snippet is written: its body as the library knows it. A file
 * sent as the whole body does not travel in a snippet, nor does an auth the send works out on its
 * own (a Digest answer, an AWS signature), so both are named apart for the window to say so. A
 * GraphQL body the send would refuse throws the same error the send throws.
 */
export function snippetRequestOf(
    resolved: ResolvedRequest,
    names: ChosenNames = new Map(),
): SnippetOfRequest {
    const { method, url, body } = resolved;

    return {
        request: {
            method,
            url,
            headers: headersOf(resolved),
            body: bodyOf(resolved, names),
            ...callOf(body),
        },
        leftOutFile: leftOutFileOf(body, names),
        leftOutAuth: resolved.signing?.scheme ?? null,
    };
}
