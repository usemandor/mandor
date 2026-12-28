import { literalQueryText, scanTemplate, type TemplateSegment } from '@mandor/schema';

import type { DataPart } from './curl-body-part.js';

type TextPiece = { kind: 'text'; text: string; json: boolean; query?: string };

/**
 * A file curl would read. `whole` when it sends its bytes as they are; `textOf` is what its
 * content sends once it is read.
 */
export type FilePiece = {
    kind: 'file';
    path: string;
    json: boolean;
    whole: boolean;
    textOf: (content: string) => TextPiece;
};

/**
 * A piece of the body: text to send, or a file. `query` is the text as query rows read it, when
 * that is not the text itself: `-G` moves it there.
 */
export type DataPiece = TextPiece | FilePiece;

/** A literal stretch, encoded; a placeholder as it was written, or it would stop being one. */
function encodedSegment(segment: TemplateSegment): string {
    if (segment.kind === 'variable') {
        return `{{${segment.name}}}`;
    }

    return encodeURIComponent(segment.text);
}

function encodeTemplate(text: string): string {
    return scanTemplate(text).map(encodedSegment).join('');
}

function named(name: string, content: string): string {
    return name === '' ? content : `${name}=${content}`;
}

/** The content as a row holds it: what would cut it into another row or name is escaped. */
function rowText(name: string, content: string): string {
    const value = literalQueryText(content).replaceAll('&', '%26');

    return name === '' ? value.replaceAll('=', '%3D') : value;
}

function encodedPiece(name: string, content: string): TextPiece {
    return {
        kind: 'text',
        text: named(name, encodeTemplate(content)),
        json: false,
        query: named(name, rowText(name, content)),
    };
}

/**
 * `--data-urlencode` takes `content`, `=content`, `name=content`, `@file` or `name@file`; the
 * equals sign wins, as in curl. The name is not encoded: curl expects it encoded already.
 */
function urlencodePiece(value: string): DataPiece {
    const equals = value.indexOf('=');
    const at = value.indexOf('@');

    if (equals >= 0) {
        return encodedPiece(value.slice(0, equals), value.slice(equals + 1));
    }

    if (at >= 0) {
        const textOf = (content: string): TextPiece => encodedPiece(value.slice(0, at), content);

        return { kind: 'file', path: value.slice(at + 1), json: false, whole: false, textOf };
    }

    return encodedPiece('', value);
}

/** How an option reads the file it names, and what it says of the text. */
type FileReading = { json: boolean; whole: boolean };

/** A value that names a file after `@`, or else the text to send. */
function fileOrText(value: string, { json, whole }: FileReading): DataPiece {
    if (!value.startsWith('@')) {
        return { kind: 'text', text: value, json };
    }

    // `-d` drops the line breaks of the file it reads, as curl does.
    const textOf = (content: string): TextPiece => ({
        kind: 'text',
        text: whole ? content : content.replace(/[\r\n]/g, ''),
        json,
    });

    return { kind: 'file', path: value.slice(1), json, whole, textOf };
}

/** How each data option reads its value. `--data-raw` has no `@`; `--json` sends JSON. */
const PIECE_OF_KIND: Readonly<Record<DataPart['kind'], (value: string) => DataPiece>> = {
    data: (value) => fileOrText(value, { json: false, whole: false }),
    binary: (value) => fileOrText(value, { json: false, whole: true }),
    json: (value) => fileOrText(value, { json: true, whole: true }),
    raw: (value) => ({ kind: 'text', text: value, json: false }),
    urlencode: urlencodePiece,
};

/** What one data option sends. */
export function dataPieceOf(part: DataPart): DataPiece {
    return PIECE_OF_KIND[part.kind](part.value);
}
