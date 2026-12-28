import type { CurlNotice, RequestBody, RequestLine } from '@mandor/schema';

import { isFormPart, type BodyPart, type CurlFile } from './curl-body-part.js';
import { dataPieceOf, type DataPiece, type FilePiece } from './curl-data.js';
import { typedBody } from './curl-body-type.js';
import { formBody } from './curl-form.js';
import { headerValue } from './curl-headers.js';
import { writtenRows } from './curl-url.js';
import { fileNameOf } from './file-name-of.js';
import { withoutShellEscapes } from './shell-escapes.js';

export type CurlBodyInput = {
    parts: readonly BodyPart[];
    /** Whether `-G` was there: the data goes to the query and the body is empty. */
    get: boolean;
    /** The headers the person wrote, to know which of the implied ones are missing. */
    headers: readonly RequestLine[];
    /** The text of the files that were read, by the path the command names them with. */
    contents?: ReadonlyMap<string, string> | undefined;
};

/** The body, and what it adds: headers and query rows, and what had to be left out. */
export type CurlBodyResult = {
    body: RequestBody;
    headers: RequestLine[];
    query: RequestLine[];
    notices: CurlNotice[];
    files: CurlFile[];
};

const NONE: RequestBody = { type: 'none' };

function rowsOf(pairs: Iterable<[string, string]>): RequestLine[] {
    return [...pairs].map(([key, value]) => ({ key, value, enabled: true }));
}

function missingFrom(pairs: [string, string][], written: readonly RequestLine[]): RequestLine[] {
    return rowsOf(pairs.filter(([name]) => headerValue(written, name) === null));
}

// A single file is a binary body with no file: each person chooses their own in the app.
function binaryResult(
    piece: FilePiece,
    written: readonly RequestLine[],
): Omit<CurlBodyResult, 'files'> {
    const type = piece.json ? 'application/json' : 'application/x-www-form-urlencoded';

    return {
        body: { type: 'binary', file: '' },
        headers: missingFrom([['Content-Type', type]], written),
        query: [],
        notices: [{ code: 'dataFileCopy', subject: fileNameOf(piece.path) }],
    };
}

/** A piece as it is sent: a file that was read is the text it holds. */
function readPiece(piece: DataPiece, contents: ReadonlyMap<string, string>): DataPiece {
    if (piece.kind === 'text') {
        return piece;
    }

    const content = contents.get(piece.path);

    return content === undefined ? piece : piece.textOf(content);
}

// Only a file that is the whole body goes as its bytes; any other is read into the text.
function dataFiles(pieces: readonly DataPiece[], get: boolean): CurlFile[] {
    const alone = !get && pieces.length === 1;

    return pieces
        .filter((piece) => piece.kind === 'file')
        .map(({ path, whole }) => ({
            field: null,
            path,
            as: alone && whole && path !== '-' ? 'bytes' : 'text',
        }));
}

function dataResult(
    pieces: readonly DataPiece[],
    input: CurlBodyInput,
): Omit<CurlBodyResult, 'files'> {
    const [first] = pieces;

    // `-` is standard input, which a saved request cannot read.
    if (!input.get && pieces.length === 1 && first?.kind === 'file' && first.path !== '-') {
        return binaryResult(first, input.headers);
    }

    const notices = pieces
        .filter((piece) => piece.kind === 'file')
        .map((piece): CurlNotice => ({ code: 'dataFile', subject: piece.path }));
    const texts = pieces.filter((piece) => piece.kind === 'text');
    const joint = texts.every((piece) => piece.json) ? '' : '&';
    const text = texts.map((piece) => piece.text).join(joint);

    if (texts.length === 0) {
        return { body: NONE, headers: [], query: [], notices };
    }

    if (input.get) {
        const moved = texts
            .map((piece) => piece.query ?? withoutShellEscapes(piece.text))
            .join(joint);

        return {
            body: NONE,
            headers: [],
            query: writtenRows(moved),
            notices,
        };
    }

    const contentType = headerValue(input.headers, 'content-type') ?? '';
    const typed = typedBody({ text, json: texts.some((piece) => piece.json), contentType });

    return {
        body: typed.body,
        headers: missingFrom(typed.headers, input.headers),
        query: [],
        notices,
    };
}

/**
 * The body a curl command describes, from the options that name one. A form wins over data: they
 * are two ways to send a body and curl would refuse both. `-G` turns the data into query.
 */
export function curlBody(input: CurlBodyInput): CurlBodyResult {
    const form = input.parts.filter(isFormPart);
    const data = input.parts.filter((part) => !isFormPart(part));
    const contents = input.contents ?? new Map<string, string>();

    if (form.length === 0) {
        const named = data.map(dataPieceOf);
        const pieces = named.map((piece) => readPiece(piece, contents));

        return { ...dataResult(pieces, input), files: dataFiles(named, input.get) };
    }

    const { body, notices, files } = formBody(form, contents);
    const mixed: CurlNotice[] = data.length > 0 ? [{ code: 'mixedBody' }] : [];

    return { body, headers: [], query: [], notices: [...mixed, ...notices], files };
}
