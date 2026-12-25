import type { ImportRow } from '@mandor/ipc';
import { newId } from '@mandor/schema';

import type { ArrivingDocument } from './arriving-documents.js';

/** The row of a document nobody has read yet: its file, and why it will not be read if so. */
export function blankRow({ file, problem }: ArrivingDocument): ImportRow {
    return {
        id: newId(),
        file,
        name: file,
        state: problem === undefined ? 'reading' : 'unreadable',
        format: null,
        holds: null,
        here: false,
        notes: [],
        written: null,
        problem: problem ?? null,
        landed: null,
    };
}
