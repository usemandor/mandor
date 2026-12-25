import { MessagePort, workerData } from 'node:worker_threads';

import {
    textFault,
    type InteropFile,
    type InteropFormat,
    type InteropRead,
    type InteropScope,
} from '@mandor/interop-core';
import type { ImportProblem } from '@mandor/ipc';
import { readListed, type PickedFile } from '@mandor/store-fs';

import { faultOf, problemOf } from './problem-of.js';
import { readInThread } from './read-import.js';

/** One document to read: files of the disk, or a text that is nowhere on it. */
export type DocumentSource = { files: readonly PickedFile[] } | { name: string; text: string };

export type DocumentRead =
    | { kind: 'read'; format: string; read: InteropRead }
    /** Well written and of nobody: inside a folder nothing is said of it. */
    | { kind: 'unknown' }
    | { kind: 'unreadable'; problem: ImportProblem };

export type DocumentReadRequest = { source: DocumentSource; scope: InteropScope };

/** What crosses back: the answer, and where a fault nobody expected was thrown, for the log. */
export type DocumentReadReply = DocumentRead & { fault?: string | undefined };

/** How far into a text the marks of a format are looked for. */
const TOP = 4096;

type Document = { files: InteropFile[]; chosen: boolean };

async function opened(source: DocumentSource): Promise<Document> {
    if ('text' in source) {
        return { files: [{ path: source.name, text: source.text }], chosen: true };
    }

    return {
        files: await readListed(source.files),
        chosen: source.files.some((file) => file.chosen),
    };
}

function bytesOf(source: DocumentSource): number {
    return 'text' in source
        ? Buffer.byteLength(source.text)
        : source.files.reduce((sum, file) => sum + file.bytes, 0);
}

/** Whether some text carries, near its top, what a document of a listed format carries. */
function marked(files: readonly InteropFile[], formats: readonly InteropFormat[]): boolean {
    const marks = formats.flatMap((format) => format.marks);

    return files.some((file) => {
        const top = file.text.slice(0, TOP);

        return marks.some((mark) => top.includes(mark));
    });
}

/** Where the one text of a document stops being readable, when it does. */
function brokenAt(files: readonly InteropFile[]): ImportProblem | undefined {
    const [only, ...more] = files;
    const fault = only === undefined || more.length > 0 ? undefined : textFault(only.text);

    if (fault === undefined) {
        return undefined;
    }

    return { code: fault.cut ? 'cut' : 'broken', syntax: fault.syntax, line: fault.line };
}

/** A broken file of a folder is told only when it looks like a document; a chosen one, always. */
function unrecognized(document: Document, formats: readonly InteropFormat[]): DocumentRead {
    const broken = brokenAt(document.files);
    const told = broken !== undefined && (document.chosen || marked(document.files, formats));

    return told ? { kind: 'unreadable', problem: broken } : { kind: 'unknown' };
}

async function readWith(
    format: InteropFormat,
    files: readonly InteropFile[],
    scope: InteropScope,
): Promise<DocumentReadReply> {
    try {
        return { kind: 'read', format: format.id, read: await readInThread(format, files, scope) };
    } catch (error) {
        return {
            kind: 'unreadable',
            problem: brokenAt(files) ?? problemOf(error, { format: format.label }),
            fault: faultOf(error),
        };
    }
}

/**
 * The answer to one document: its files are opened here, the first format of the app that
 * recognizes them reads them, and nothing of it is kept once answered. A format whose document is
 * a whole workspace reads it whole, whatever door it came in through.
 */
export async function answerDocument(
    formats: readonly InteropFormat[],
    { source, scope }: DocumentReadRequest,
): Promise<DocumentReadReply> {
    try {
        const document = await opened(source);
        const format = formats.find((listed) => listed.sniff(document.files));

        return format === undefined
            ? unrecognized(document, formats)
            : await readWith(
                  format,
                  document.files,
                  format.ownWorkspace === true ? 'workspace' : scope,
              );
    } catch (error) {
        return {
            kind: 'unreadable',
            problem: problemOf(error, { bytes: bytesOf(source) }),
            fault: faultOf(error),
        };
    }
}

/** The port main hands a worker it starts to read documents, and no other worker gets. */
function documentPort(): MessagePort | undefined {
    const data: unknown = workerData;

    return typeof data === 'object' &&
        data !== null &&
        'documents' in data &&
        data.documents instanceof MessagePort
        ? data.documents
        : undefined;
}

/**
 * The body of a worker that reads documents, one after another until main ends it. In a worker
 * that was not started for them it does nothing, so one bundle serves both kinds of read.
 */
export function serveDocumentReads(
    formats: readonly InteropFormat[],
    port: MessagePort | undefined = documentPort(),
): void {
    port?.on('message', (request: DocumentReadRequest) => {
        void answerDocument(formats, request).then((reply) => {
            port.postMessage(reply);
        });
    });
}
