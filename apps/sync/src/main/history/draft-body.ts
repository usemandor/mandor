import { readFile } from 'node:fs/promises';

import { postDataBodyOf } from '@mandor/interop-formats';
import { decodedBytes, encodingOf } from '@mandor/runner';
import { bodyTextOf, type HistoryEntry, type RequestBody, type ResponseBody } from '@mandor/schema';
import { bodyFile } from '@mandor/store-fs';

import type { Namer } from './secret-namer.js';

/** The most a stored body is read back to open it again: past it, no editor is pleasant. */
const DRAFT_BODY_BYTES = 10 * 1024 * 1024;

/** The body of the request to open, and the files it sent: an empty name is a body that was one. */
export type DraftBody = { body: RequestBody; files: string[] };

type Headers = HistoryEntry['request']['headers'];

type Converted = (text: string, contentType: string) => DraftBody;

const LEFT_OUT: DraftBody = { body: { type: 'binary', file: '' }, files: [''] };

function fieldsOf(text: string, contentType: string) {
    return postDataBodyOf({ mimeType: contentType, text }).body?.fields ?? [];
}

function urlencodedOf(text: string, contentType: string): DraftBody {
    const fields = fieldsOf(text, contentType).map(({ key, value }) => ({
        key,
        value,
        enabled: true,
    }));

    return { body: { type: 'urlencoded', fields }, files: [] };
}

/** What a field of a form comes back with: a file stays behind. */
const CARRIED: Record<'text' | 'file', (value: string) => string> = {
    text: (value) => value,
    file: () => '',
};

/** A file of a form stays behind: its field comes back empty, and its name is told. */
function formOf(text: string, contentType: string): DraftBody {
    const read = fieldsOf(text, contentType);
    const fields = read.map((field) => ({ ...field, value: CARRIED[field.kind](field.value) }));
    const files = read.filter((field) => field.kind === 'file').map((field) => field.value);

    return { body: { type: 'form', fields }, files };
}

function written(type: 'json' | 'xml' | 'text'): Converted {
    return (content) => ({ body: { type, content }, files: [] });
}

/** The first pattern that names the media type says how its text comes back. */
const CONVERSIONS: readonly (readonly [RegExp, Converted])[] = [
    [/^application\/x-www-form-urlencoded$/u, urlencodedOf],
    [/^multipart\/form-data$/u, formOf],
    [/^application\/json$|\+json$/u, written('json')],
    [/[/+]xml$/u, written('xml')],
    [/^text\/|^application\/(javascript|graphql)$/u, written('text')],
];

async function bytesOf(root: string, body: ResponseBody): Promise<Uint8Array | undefined> {
    if (body.kind === 'inline') {
        return decodedBytes(body);
    }

    if (body.bytes > DRAFT_BODY_BYTES) {
        return undefined;
    }

    return readFile(bodyFile(root, body.ref)).catch(() => undefined);
}

/** A form carries the bytes of its files between its parts, so it is read whatever they are. */
function textOf(bytes: Uint8Array, headers: Headers, mime: string): string | undefined {
    if (mime === 'multipart/form-data') {
        return new TextDecoder().decode(bytes);
    }

    return bodyTextOf({ body: { kind: 'inline', ...encodingOf(bytes) }, headers });
}

/** The text a remembered request carried, for a body nothing types; empty when it is gone. */
export async function draftTextOf(root: string, request: HistoryEntry['request']): Promise<string> {
    const { body, headers } = request;
    const bytes = body === null ? undefined : await bytesOf(root, body);

    return bytes === undefined ? '' : (textOf(bytes, headers, '') ?? '');
}

/**
 * The body of a remembered request as the editor holds one, its secrets named. A file, bytes with
 * no text, or a body that is gone or too big to edit does not travel.
 */
export async function draftBodyOf(
    root: string,
    request: HistoryEntry['request'],
    named: Namer,
): Promise<DraftBody> {
    if (request.body === null) {
        return { body: { type: 'none' }, files: [] };
    }

    const contentType =
        request.headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';
    const mime = (contentType.split(';')[0] ?? '').trim().toLowerCase();
    const converted = CONVERSIONS.find(([pattern]) => pattern.test(mime))?.[1];
    const bytes = converted === undefined ? undefined : await bytesOf(root, request.body);
    const text = bytes === undefined ? undefined : textOf(bytes, request.headers, mime);

    return converted === undefined || text === undefined
        ? LEFT_OUT
        : converted(named(text), named(contentType));
}
