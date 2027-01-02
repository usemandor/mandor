import { graphqlPayload } from '@mandor/graphql';
import { bodyAccept, bodyContentType } from '@mandor/schema';
import type { SendBody } from '@mandor/transport-sync';

import { bodyFileBytes, type BodyFilesPlace, type GivenFiles } from './body-file-bytes.js';
import { type MultipartPart, multipartOf } from './multipart.js';
import type { ResolvedBody, ResolvedBodyOf } from './request-templates.js';

type Header = readonly [string, string];

/** A body that leaves as the bytes of an HTTP request: a gRPC call writes its own message. */
export type HttpBody = Exclude<ResolvedBody, { type: 'grpc' }>;

type FormField = ResolvedBodyOf<'form'>['fields'][number];

/** What goes on the wire for the body, and the headers once the type it implies is added. */
export type BodyBytes = { bytes: SendBody | undefined; headers: Header[] };

/** `rewritten` replaces the type written by hand, which the bytes no longer match. */
type Encoded = { bytes: SendBody | undefined; contentType?: string | null; rewritten?: string };

/** A field, and the file handed to the run for it, if one was. */
type Part = FormField & { given?: string | undefined };

/** The files handed to the run for a field, which only a file field takes. */
function pathsHandedTo({ kind, key }: FormField, given: GivenFiles | undefined) {
    if (kind !== 'file') {
        return undefined;
    }

    return given?.fields.get(key);
}

/**
 * The fields that make the parts. A file field the run was handed files for sends one part per
 * file, where its first row stands, each with the type of the row of its turn.
 */
function partsOf(fields: readonly FormField[], given: GivenFiles | undefined): Part[] {
    return fields.flatMap((field): Part[] => {
        const paths = pathsHandedTo(field, given);

        if (paths === undefined) {
            return [field];
        }

        const rows = fields.filter((other) => other.kind === 'file' && other.key === field.key);

        if (rows[0] !== field) {
            return [];
        }

        return paths.map((path, turn) => ({ ...(rows[turn] ?? field), given: path }));
    });
}

async function partOf(place: BodyFilesPlace, field: Part): Promise<MultipartPart> {
    const named = { name: field.key, type: field.contentType };

    if (field.kind === 'file') {
        const { key, value, local, given } = field;
        const file = { path: value, local, field: key, given };

        return { ...named, ...(await bodyFileBytes(place, file)) };
    }

    return { ...named, text: field.value };
}

/** A `multipart/…` type written by hand stays, completed with the boundary of the body. */
async function formOf(
    place: BodyFilesPlace,
    body: ResolvedBodyOf<'form'>,
    written: string | undefined,
): Promise<Encoded> {
    const fields = partsOf(body.fields, place.given);
    const parts = await Promise.all(fields.map((field) => partOf(place, field)));
    const multipart = written?.trimStart().toLowerCase().startsWith('multipart/') === true;

    const built = await multipartOf(parts, multipart ? written : undefined);

    return multipart ? { ...built, rewritten: built.contentType } : built;
}

async function binaryOf(place: BodyFilesPlace, body: ResolvedBodyOf<'binary'>): Promise<Encoded> {
    const file = { path: body.file, local: body.local, given: place.given?.body };
    const { bytes } = await bodyFileBytes(place, file);

    return { bytes };
}

/** A body written as text: its utf-8, under the type the body implies. */
function textOf(body: ResolvedBody, text: string): Encoded {
    return {
        bytes: new TextEncoder().encode(text),
        contentType: bodyContentType(body),
    };
}

function contentOf(_place: BodyFilesPlace, body: ResolvedBodyOf<'json' | 'text' | 'xml'>): Encoded {
    return textOf(body, body.content);
}

/** Each type of body as bytes. A file is read as it is, with no type of its own. */
const BYTES_OF_TYPE: {
    [T in HttpBody['type']]: (
        place: BodyFilesPlace,
        body: ResolvedBodyOf<T>,
        written: string | undefined,
    ) => Encoded | Promise<Encoded>;
} = {
    binary: binaryOf,
    form: formOf,
    graphql: (_place, body) => textOf(body, graphqlPayload(body)),
    json: contentOf,
    none: () => ({ bytes: undefined }),
    text: contentOf,
    urlencoded: (_place, body) => textOf(body, new URLSearchParams(body.fields).toString()),
    xml: contentOf,
};

function bytesIn<T extends HttpBody['type']>(
    type: T,
    place: BodyFilesPlace,
    body: ResolvedBodyOf<T>,
    written: string | undefined,
): Encoded | Promise<Encoded> {
    return BYTES_OF_TYPE[type](place, body, written);
}

/** The line, when the body implies one and the user wrote none of that name, whatever its case. */
function impliedLine(
    headers: readonly Header[],
    name: string,
    value: string | null | undefined,
): Header[] {
    const written = headers.some(([key]) => key.toLowerCase() === name);

    if (typeof value !== 'string' || written) {
        return [];
    }

    return [[name, value]];
}

function isContentType(name: string): boolean {
    return name.toLowerCase() === 'content-type';
}

function retyped(headers: readonly Header[], contentType: string): Header[] {
    return headers.map(([name, value]) => [name, isContentType(name) ? contentType : value]);
}

/**
 * The bytes of the body and the headers to send with them. The content type the body implies,
 * and the type of answer it asks back, are added only when the user wrote none: what they typed
 * in the headers is what they meant, whatever the body.
 */
export async function requestBodyBytes(
    place: BodyFilesPlace,
    body: HttpBody,
    headers: readonly Header[],
): Promise<BodyBytes> {
    const written = headers.find(([key]) => isContentType(key))?.[1];
    const { bytes, contentType, rewritten } = await bytesIn(body.type, place, body, written);
    const sent = rewritten === undefined ? headers : retyped(headers, rewritten);
    const implied = [
        ...impliedLine(headers, 'content-type', contentType),
        ...impliedLine(headers, 'accept', bodyAccept(body)),
    ];

    return { bytes, headers: [...sent, ...implied] };
}
