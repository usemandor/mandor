import { IMPORT_FILE_BYTES, listDocuments, type InteropFormat } from '@mandor/interop-core';
import type { ImportDropped, ImportProblem } from '@mandor/ipc';
import { listPicked, PICK_LIMITS, PickTooLargeError, type PickedFile } from '@mandor/store-fs';

import type { DocumentSource } from './serve-document-reads.js';

/** A document on its way into the list: what to read, and what to show of it meanwhile. */
export type ArrivingDocument = {
    file: string;
    /** Picked or dropped by hand: it is answered whatever it is. */
    chosen: boolean;
    source: DocumentSource;
    bytes: number;
    /** Why it will not be read, when that is known before reading it. */
    problem?: ImportProblem | undefined;
};

/** What was chosen in a dialog, or dropped: paths of the disk and texts that are nowhere on it. */
export type Arrival = { paths: readonly string[]; texts: readonly ImportDropped[] };

const MIB = 1024 * 1024;

function tooBig(bytes: number): ImportProblem {
    return { code: 'too-big', megabytes: Math.ceil(bytes / MIB) };
}

function listedDocument(name: string, files: readonly PickedFile[], chosen: boolean) {
    const large = files.find((file) => file.bytes > IMPORT_FILE_BYTES);
    const bytes = files.reduce((sum, file) => sum + file.bytes, 0);

    return {
        file: name,
        chosen,
        source: { files },
        bytes,
        ...(large === undefined ? {} : { problem: tooBig(large.bytes) }),
    };
}

/** A dropped text, or the size of one too large to have crossed. */
function dropped(document: ImportDropped): ArrivingDocument[] {
    if ('path' in document) {
        return [];
    }

    if ('megabytes' in document) {
        const bytes = document.megabytes * MIB;

        return [
            {
                file: document.name,
                chosen: true,
                source: { name: document.name, text: '' },
                bytes,
                problem: tooBig(bytes),
            },
        ];
    }

    const { name, text } = document;

    return [{ file: name, chosen: true, source: { name, text }, bytes: Buffer.byteLength(text) }];
}

/**
 * The documents of what arrived, told from the names and sizes alone. All of it past what one
 * import reads is refused whole, before anything is opened; one file past its own limit refuses
 * its document alone.
 */
export async function arrivingDocuments(
    { paths, texts }: Arrival,
    formats: readonly InteropFormat[],
    signal: AbortSignal,
): Promise<ArrivingDocument[]> {
    const listed = listDocuments(await listPicked(paths, signal), formats);
    const documents = [
        ...listed.map(({ name, files, chosen }) => listedDocument(name, files, chosen)),
        ...texts.flatMap(dropped),
    ];
    const total = documents.reduce((sum, document) => sum + document.bytes, 0);

    if (total > PICK_LIMITS.totalBytes) {
        throw new PickTooLargeError('the batch');
    }

    return documents;
}
