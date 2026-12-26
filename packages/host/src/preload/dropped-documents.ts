import { largestLimit, type ImportDropped } from '@mandor/ipc';
import { MIB_BYTES } from '@mandor/schema';

/** Where a dropped file is on this machine, and '' when it is nowhere: the window never learns it. */
export type PathOfFile = (file: File) => string;

/** The most an import can be set to take. Main knows what it is set to, and holds to it. */
const MOST_BYTES = largestLimit('limits.importFileMb') * MIB_BYTES;

/**
 * What was dropped, as main can find it again. A file dragged out of another program, or made by
 * the page, is nowhere on disk, so its text crosses; one no import takes crosses as its size.
 */
export function droppedDocuments(
    files: readonly File[],
    pathOf: PathOfFile,
): Promise<ImportDropped[]> {
    return Promise.all(files.map((file) => droppedDocument(file, pathOf)));
}

async function droppedDocument(file: File, pathOf: PathOfFile): Promise<ImportDropped> {
    const path = pathOf(file);

    if (path !== '') {
        return { path };
    }

    if (file.size > MOST_BYTES) {
        return { name: file.name, megabytes: Math.ceil(file.size / MIB_BYTES) };
    }

    return { name: file.name, text: await file.text() };
}
