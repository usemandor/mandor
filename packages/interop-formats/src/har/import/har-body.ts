import type { InteropBodyField, InteropRequestBody } from '@mandor/interop-core';

import type { HarContent, HarPostData } from '../document/har-schema.js';
import { baseMime, isTextMime } from './text-mime.js';

type HarParam = NonNullable<HarPostData['params']>[number];

/** The body a recorded request carried, or the mark that it was bytes no row can hold. */
export function postDataBodyOf(postData: HarPostData | undefined): {
    body: InteropRequestBody | undefined;
    binary: boolean;
} {
    if (postData === undefined) {
        return { body: undefined, binary: false };
    }

    const contentType = baseMime(postData.mimeType);
    const value = postData.text ?? '';
    const fields = fieldsOf(postData, contentType);

    if (fields !== undefined) {
        return { body: { contentType, value, required: true, fields }, binary: false };
    }

    if (isTextMime(contentType)) {
        return { body: { contentType, value, required: true }, binary: false };
    }

    return { body: { contentType, value: '', required: true }, binary: true };
}

/** The body of a recorded response as example text, or the mark that it was bytes. */
export function exampleBodyOf(content: HarContent | undefined): {
    body: string;
    binary: boolean;
} {
    if (content === undefined) {
        return { body: '', binary: false };
    }

    const raw = content.text ?? '';
    const text = (DECODERS.get(content.encoding ?? '') ?? asWritten)(raw);

    if (text === undefined || !isTextMime(baseMime(content.mimeType))) {
        return { body: '', binary: true };
    }

    return { body: text, binary: false };
}

/** How a recorded text is read back by the encoding it was stored in; none stored is as written. */
const DECODERS = new Map<string, (raw: string) => string | undefined>([['base64', decoded]]);

function asWritten(raw: string): string {
    return raw;
}

function decoded(base64: string): string | undefined {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(base64, 'base64'));
    } catch {
        return undefined;
    }
}

/** The mime types whose body is rows, and how each reads them off the recorded request. */
const ROWS = new Map<string, (postData: HarPostData) => InteropBodyField[]>([
    ['multipart/form-data', multipartRows],
    ['application/x-www-form-urlencoded', urlencodedRows],
]);

function fieldsOf(postData: HarPostData, mime: string): InteropBodyField[] | undefined {
    return ROWS.get(mime)?.(postData);
}

/** The text is what was sent: Chrome writes the params as they read there, still encoded. */
function urlencodedRows(postData: HarPostData): InteropBodyField[] {
    const text = postData.text ?? '';

    if (text === '') {
        return (postData.params ?? []).map(fieldOf);
    }

    return [...new URLSearchParams(text)].map(([key, value]) => ({
        key,
        value,
        enabled: true,
        kind: 'text',
    }));
}

/** Firefox writes no params for a form, only the text that was sent. */
function multipartRows(postData: HarPostData): InteropBodyField[] {
    const params = postData.params ?? [];

    return (params.length > 0 ? params : partsOf(postData)).map(fieldOf);
}

const BOUNDARY = /;\s*boundary=(?:"([^"]+)"|([^;\s]+))/iu;

/** The boundary the type names, else the one the first line of the body opens with. */
function boundaryOf(mimeType: string, text: string): string | undefined {
    const written = BOUNDARY.exec(mimeType);

    return written?.[1] ?? written?.[2] ?? /^--([^\r\n]+)/u.exec(text)?.[1];
}

function partsOf({ mimeType, text = '' }: HarPostData): HarParam[] {
    const boundary = boundaryOf(mimeType, text);

    if (boundary === undefined) {
        return [];
    }

    const delimiter = boundary.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const [, ...pieces] = text.split(new RegExp(`(?:^|\\r?\\n)--${delimiter}`, 'u'));
    const closing = pieces.findIndex((piece) => piece.startsWith('--'));

    return pieces.slice(0, closing === -1 ? pieces.length : closing).flatMap(partOf);
}

/** One part: what its heads say of it, and everything after the first empty line. */
function partOf(piece: string): HarParam[] {
    const [, heads = '', value = ''] =
        /^[ \t]*\r?\n([\s\S]*?)\r?\n\r?\n([\s\S]*)$/u.exec(piece) ?? [];
    const name = parameterOf(heads, 'name');

    if (name === undefined) {
        return [];
    }

    const fileName = parameterOf(heads, 'filename');
    const contentType = /^content-type:\s*(.+?)\s*$/imu.exec(heads)?.[1];

    return [
        {
            name,
            value,
            ...(fileName === undefined ? {} : { fileName }),
            ...(contentType === undefined ? {} : { contentType }),
        },
    ];
}

function parameterOf(heads: string, name: string): string | undefined {
    const found = new RegExp(`;\\s*${name}=(?:"([^"]*)"|([^;\\r\\n]+))`, 'iu').exec(heads);

    return found?.[1] ?? found?.[2];
}

function fieldOf(param: HarParam): InteropBodyField {
    const field: InteropBodyField = {
        key: param.name,
        value: param.fileName ?? param.value ?? '',
        enabled: true,
        kind: param.fileName === undefined ? 'text' : 'file',
    };

    return param.contentType === undefined ? field : { ...field, contentType: param.contentType };
}
