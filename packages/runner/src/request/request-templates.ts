import {
    isSentQueryRow,
    queryValueOf,
    type GrpcBlock,
    type HttpSend,
    type LocalFile,
    type RequestLine,
    type SendableBody,
    type SendableBodyOf,
} from '@mandor/schema';
import { wireJson } from '@mandor/validate';

/** What a send resolves of the body: texts and names already final, files still to be read. */
export type ResolvedBody =
    | { type: 'none' }
    | { type: 'json' | 'text' | 'xml'; content: string }
    | { type: 'urlencoded'; fields: [string, string][] }
    | { type: 'form'; fields: ResolvedFormField[] }
    | { type: 'binary'; file: string; local?: LocalFile | undefined }
    | { type: 'graphql'; query: string; variables: string; operationName?: string | undefined }
    | ({ type: 'grpc' } & GrpcBlock);

/** A field of a multipart form as it goes out. */
type ResolvedFormField = {
    key: string;
    value: string;
    kind: 'text' | 'file';
    contentType?: string | undefined;
    local?: LocalFile | undefined;
};

/** The resolved body of one type; an intersection for the same reason as `RequestBodyOf`. */
export type ResolvedBodyOf<T extends ResolvedBody['type']> = ResolvedBody & { type: T };

type Row<T extends RequestLine> = { line: T; index: number };

/** The rows that go on the wire: switched on and named. The index is the one the user sees. */
function sendable<T extends RequestLine>(lines: readonly T[]): Row<T>[] {
    return lines
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => line.enabled && line.key !== '');
}

/** The query goes out with whatever has a name or a value: `=c` is a pair of its own. */
function queryRows(lines: readonly RequestLine[]): Row<RequestLine>[] {
    return lines.map((line, index) => ({ line, index })).filter(({ line }) => isSentQueryRow(line));
}

function rowTemplates(prefix: string, rows: Row<RequestLine>[]): Record<string, string> {
    return Object.fromEntries(
        rows.flatMap(({ line, index }) => [
            [`${prefix}:${String(index)}:key`, line.key],
            [`${prefix}:${String(index)}:value`, line.value],
        ]),
    );
}

/** The templates of a list of rows that are sent, keyed by the row. */
export function linesTemplates(
    prefix: string,
    lines: readonly RequestLine[],
): Record<string, string> {
    return rowTemplates(prefix, sendable(lines));
}

type Templates = Record<string, string>;

function noTemplates(): Templates {
    return {};
}

function fieldTemplates(body: SendableBodyOf<'form' | 'urlencoded'>): Templates {
    return linesTemplates('field', body.fields);
}

/** A form writes `{{var}}` in the type a field names too. */
function formTemplates(body: SendableBodyOf<'form'>): Templates {
    const types = sendable(body.fields).flatMap(({ line, index }): [string, string][] =>
        line.contentType === undefined ? [] : [[`field:${String(index)}:type`, line.contentType]],
    );

    return { ...fieldTemplates(body), ...Object.fromEntries(types) };
}

function contentTemplates(body: SendableBodyOf<'json' | 'text' | 'xml'>): Templates {
    return { body: body.content };
}

/** The texts each type of body writes `{{var}}` in. A file names no text. */
const TEMPLATES_OF_TYPE: {
    [T in SendableBody['type']]: (body: SendableBodyOf<T>) => Templates;
} = {
    binary: noTemplates,
    form: formTemplates,
    // The query is GraphQL as written: its `$name` are not ours and a `{{` in it is a string.
    graphql: (body) => ({ 'graphql:variables': body.variables }),
    grpc: (body) => ({
        'grpc:message': wireJson(body.message),
        'grpc:authority': body.authority ?? '',
    }),
    // The editor writes JSONC: what reaches the server is the JSON it means.
    json: (body) => ({ body: wireJson(body.content) }),
    none: noTemplates,
    text: contentTemplates,
    urlencoded: fieldTemplates,
    xml: contentTemplates,
};

function templatesIn<T extends SendableBody['type']>(type: T, body: SendableBodyOf<T>): Templates {
    return TEMPLATES_OF_TYPE[type](body);
}

function bodyTemplates(body: SendableBody): Templates {
    return templatesIn(body.type, body);
}

/**
 * Every text of the request that takes `{{var}}`, keyed by where it came from, so the whole
 * request resolves in one pass and a missing name is found once, whichever field it was in.
 */
export function requestTemplates(request: HttpSend): Record<string, string> {
    return {
        url: request.url,
        ...rowTemplates('query', queryRows(request.query)),
        ...linesTemplates('header', request.headers),
        ...linesTemplates('path', request.pathParams),
        ...bodyTemplates(request.body),
    };
}

/**
 * The resolved text of one template. Every template the request wrote is resolved, so a key that
 * is not there is a template nobody wrote, and it reads empty.
 */
export function resolvedText(values: Record<string, string>, key: string): string {
    return values[key] ?? '';
}

/** The pairs of one list of rows, resolved. */
export function resolvedPairs(
    prefix: string,
    lines: readonly RequestLine[],
    values: Record<string, string>,
): [string, string][] {
    return sendable(lines).map(({ index }) => [
        resolvedText(values, `${prefix}:${String(index)}:key`),
        resolvedText(values, `${prefix}:${String(index)}:value`),
    ]);
}

/** The query rows resolved; a name written with no `=` carries no value. */
export function resolvedQuery(
    lines: readonly RequestLine[],
    values: Record<string, string>,
): [string, string | null][] {
    return queryRows(lines).map(({ line, index }) => [
        resolvedText(values, `query:${String(index)}:key`),
        queryValueOf(line, resolvedText(values, `query:${String(index)}:value`)),
    ]);
}

function resolvedContent(
    body: SendableBodyOf<'json' | 'text' | 'xml'>,
    values: Templates,
): ResolvedBody {
    return { type: body.type, content: resolvedText(values, 'body') };
}

function resolvedField(
    { line, index }: Row<SendableBodyOf<'form'>['fields'][number]>,
    values: Templates,
): ResolvedFormField {
    const at = `field:${String(index)}`;

    return {
        key: resolvedText(values, `${at}:key`),
        value: resolvedText(values, `${at}:value`),
        kind: line.kind,
        ...(line.local !== undefined && { local: line.local }),
        ...(line.contentType !== undefined && {
            contentType: resolvedText(values, `${at}:type`),
        }),
    };
}

function asWritten(body: SendableBodyOf<'binary' | 'none'>): ResolvedBody {
    return body;
}

/** Each type of body with the texts it wrote `{{var}}` in resolved. */
const RESOLVED_OF_TYPE: {
    [T in SendableBody['type']]: (body: SendableBodyOf<T>, values: Templates) => ResolvedBody;
} = {
    binary: asWritten,
    form: (body, values) => ({
        type: 'form',
        fields: sendable(body.fields).map((row) => resolvedField(row, values)),
    }),
    graphql: (body, values) => ({ ...body, variables: resolvedText(values, 'graphql:variables') }),
    grpc: (body, values) => ({
        ...body,
        message: resolvedText(values, 'grpc:message'),
        ...(body.authority !== undefined && {
            authority: resolvedText(values, 'grpc:authority'),
        }),
    }),
    json: resolvedContent,
    none: asWritten,
    text: resolvedContent,
    urlencoded: (body, values) => ({
        type: 'urlencoded',
        fields: resolvedPairs('field', body.fields, values),
    }),
    xml: resolvedContent,
};

function resolvedIn<T extends SendableBody['type']>(
    type: T,
    body: SendableBodyOf<T>,
    values: Templates,
): ResolvedBody {
    return RESOLVED_OF_TYPE[type](body, values);
}

/** The body of the request with its texts resolved. */
export function resolvedBody(body: SendableBody, values: Record<string, string>): ResolvedBody {
    return resolvedIn(body.type, body, values);
}
