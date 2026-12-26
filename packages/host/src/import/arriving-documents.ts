import { listDocuments, type InteropFormat, type ListedDocument } from '@mandor/interop-core';
import type { ImportDropped, ImportProblem } from '@mandor/ipc';
import { MIB_BYTES } from '@mandor/schema';
import { listPicked, type PickedFile } from '@mandor/store-fs';

import { importSizesInForce } from '../limits/limits-in-force.js';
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

/** The documents of what arrived, or the most bytes all of it may weigh when it weighs more. */
export type Arrived = { documents: ArrivingDocument[] } | { over: number };

function listedDocument(
    { name, files, chosen }: ListedDocument<PickedFile>,
    limit: number,
): ArrivingDocument {
    const large = files.some((file) => file.bytes > limit);
    const bytes = files.reduce((sum, file) => sum + file.bytes, 0);

    return {
        file: name,
        chosen,
        source: { files },
        bytes,
        ...(large ? { problem: { code: 'too-big', limit } } : {}),
    };
}

/** A text past the limit is let go of at once: what stays in the list is its name and its weight. */
function droppedDocument(name: string, text: string, bytes: number, limit: number) {
    return bytes > limit
        ? {
              file: name,
              chosen: true,
              source: { name, text: '' },
              bytes,
              problem: { code: 'too-big' as const, limit },
          }
        : { file: name, chosen: true, source: { name, text }, bytes };
}

/** A dropped text, or the size of one too large to have crossed. */
function dropped(document: ImportDropped, limit: number): ArrivingDocument[] {
    if ('path' in document) {
        return [];
    }

    const { name } = document;

    if ('megabytes' in document) {
        return [droppedDocument(name, '', document.megabytes * MIB_BYTES, limit)];
    }

    return [droppedDocument(name, document.text, Buffer.byteLength(document.text), limit)];
}

/**
 * The documents of what arrived, told from the names and sizes alone. All of it past what one
 * import takes is refused whole, before anything is opened; one file past its own limit refuses
 * its document alone. The limits are the ones of the settings now.
 */
export async function arrivingDocuments(
    { paths, texts }: Arrival,
    formats: readonly InteropFormat[],
    signal: AbortSignal,
): Promise<Arrived> {
    const listed = listDocuments(await listPicked(paths, signal), formats);
    const { fileBytes, totalBytes } = importSizesInForce();
    const documents = [
        ...listed.map((document) => listedDocument(document, fileBytes)),
        ...texts.flatMap((document) => dropped(document, fileBytes)),
    ];
    const total = documents.reduce((sum, document) => sum + document.bytes, 0);

    return total > totalBytes ? { over: totalBytes } : { documents };
}
