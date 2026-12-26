import { basename } from 'node:path';

import { graphqlPayload } from '@mandor/graphql';
import { bodyAccept, bodyContentType } from '@mandor/schema';

import { type MultipartPart, multipartOf } from './multipart.js';
import { readRepoFile } from './repo-file.js';
import type { ResolvedBody, ResolvedBodyOf } from './request-templates.js';

type Header = readonly [string, string];

type FormField = ResolvedBodyOf<'form'>['fields'][number];

/** What goes on the wire for the body, and the headers once the type it implies is added. */
export type BodyBytes = { bytes: Uint8Array | undefined; headers: Header[] };

/** `rewritten` replaces the type written by hand, which the bytes no longer match. */
type Encoded = { bytes: Uint8Array | undefined; contentType?: string | null; rewritten?: string };

async function partOf(root: string, field: FormField): Promise<MultipartPart> {
    if (field.kind === 'file') {
        const bytes = await readRepoFile(root, field.value);

        return { name: field.key, filename: basename(field.value), bytes };
    }

    return { name: field.key, text: field.value };
}

/** A file row whose file was never chosen carries nothing: it stays behind, as one switched off. */
function travels(field: FormField): boolean {
    return field.kind !== 'file' || field.value !== '';
}

/** A `multipart/…` type written by hand stays, completed with the boundary of the body. */
async function formOf(
    root: string,
    body: ResolvedBodyOf<'form'>,
    written: string | undefined,
): Promise<Encoded> {
    const fields = body.fields.filter(travels);
    const parts = await Promise.all(fields.map((field) => partOf(root, field)));
    const multipart = written?.trimStart().toLowerCase().startsWith('multipart/') === true;

    const built = multipartOf(parts, multipart ? written : undefined);

    return multipart ? { ...built, rewritten: built.contentType } : built;
}

/** A file body with no file chosen is a request with no body. */
async function binaryOf(root: string, body: ResolvedBodyOf<'binary'>): Promise<Encoded> {
    if (body.file === '') {
        return { bytes: undefined };
    }

    return { bytes: await readRepoFile(root, body.file) };
}

/** A body written as text: its utf-8, under the type the body implies. */
function textOf(body: ResolvedBody, text: string): Encoded {
    return {
        bytes: new TextEncoder().encode(text),
        contentType: bodyContentType(body),
    };
}

function contentOf(_root: string, body: ResolvedBodyOf<'json' | 'text' | 'xml'>): Encoded {
    return textOf(body, body.content);
}

/** Each type of body as bytes. A file is read from the repo as it is, with no type of its own. */
const BYTES_OF_TYPE: {
    [T in ResolvedBody['type']]: (
        root: string,
        body: ResolvedBodyOf<T>,
        written: string | undefined,
    ) => Encoded | Promise<Encoded>;
} = {
    binary: binaryOf,
    form: formOf,
    graphql: (_root, body) => textOf(body, graphqlPayload(body)),
    json: contentOf,
    none: () => ({ bytes: undefined }),
    text: contentOf,
    urlencoded: (_root, body) => textOf(body, new URLSearchParams(body.fields).toString()),
    xml: contentOf,
};

function bytesIn<T extends ResolvedBody['type']>(
    type: T,
    root: string,
    body: ResolvedBodyOf<T>,
    written: string | undefined,
): Encoded | Promise<Encoded> {
    return BYTES_OF_TYPE[type](root, body, written);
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
    root: string,
    body: ResolvedBody,
    headers: readonly Header[],
): Promise<BodyBytes> {
    const written = headers.find(([key]) => isContentType(key))?.[1];
    const { bytes, contentType, rewritten } = await bytesIn(body.type, root, body, written);
    const sent = rewritten === undefined ? headers : retyped(headers, rewritten);
    const implied = [
        ...impliedLine(headers, 'content-type', contentType),
        ...impliedLine(headers, 'accept', bodyAccept(body)),
    ];

    return { bytes, headers: [...sent, ...implied] };
}
