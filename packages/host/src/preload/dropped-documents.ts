import { IMPORT_FILE_BYTES } from '@mandor/interop-core';
import type { ImportDropped } from '@mandor/ipc';

/** Where a dropped file is on this machine, and '' when it is nowhere: the window never learns it. */
export type PathOfFile = (file: File) => string;

const MIB = 1024 * 1024;

/**
 * What was dropped, as main can find it again. A file dragged out of another program, or made by
 * the page, is nowhere on disk, so its text crosses; one too large to import crosses as its size.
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

    if (file.size > IMPORT_FILE_BYTES) {
        return { name: file.name, megabytes: Math.ceil(file.size / MIB) };
    }

    return { name: file.name, text: await file.text() };
}
