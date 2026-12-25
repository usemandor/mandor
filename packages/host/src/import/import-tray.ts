import type { InteropFormat } from '@mandor/interop-core';
import type { ImportDoor, ImportRow } from '@mandor/ipc';
import { newId } from '@mandor/schema';
import type { ImportKeeps } from '@mandor/store-fs';

import type { Logger } from '../log/create-logger.js';
import type { ActiveRepo } from '../origin/active-repo.js';
import type { ArrivingDocument } from './arriving-documents.js';
import type { DocumentReaders } from './document-readers.js';
import { ImportCancelledError } from './import-cancelled-error.js';
import { arrivalsOf, holdsOf, isHere, notesOf, type Arrivals } from './read-facts.js';
import { createReadMemory, type ReadMemory } from './read-memory.js';
import { createRowPushes, type RowPushes } from './row-pushes.js';
import type { DocumentRead } from './serve-document-reads.js';

/** A document of the list, as main keeps it. The window is told its `row` and nothing else. */
export type TrayEntry = ArrivingDocument & {
    door: ImportDoor;
    /** The origin it was added in: where it lands, whatever is open when it does. */
    origin: ActiveRepo;
    row: ImportRow;
    reading: AbortController;
    /** What it brings that a workspace may hold, once read. */
    arrivals?: Arrivals | undefined;
};

export type ImportTray = {
    add: (documents: readonly ArrivingDocument[], door: ImportDoor, origin: ActiveRepo) => void;
    rows: () => ImportRow[];
    entry: (id: string) => TrayEntry | undefined;
    update: (id: string, patch: Partial<ImportRow>) => void;
    /** What a document holds, from memory or read again; it is not remembered twice. */
    read: (entry: TrayEntry) => Promise<DocumentRead>;
    /** Forgets what was read of it, so writing it again takes what its source holds now. */
    unread: (id: string) => void;
    /** Reads again a row that could not be read. */
    reread: (id: string) => void;
    /** Takes documents out of the list; one being written stays. */
    forget: (ids: readonly string[]) => void;
    /** Takes out all but what is being written, as a closed window does. */
    forgetIdle: () => void;
    subscribe: RowPushes['subscribe'];
};

export type ImportTrayDeps = ImportKeeps & {
    formats: readonly InteropFormat[];
    readers: DocumentReaders;
    logger: Logger;
};

type Tray = ImportTrayDeps & {
    entries: Map<string, TrayEntry>;
    memory: ReadMemory<DocumentRead>;
    pushes: RowPushes;
};

function blankRow({ file, problem }: ArrivingDocument): ImportRow {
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

/**
 * The list of documents of every import, which main keeps: it outlives the dialog and the window,
 * reads each document on its own and tells the rows that changed.
 */
export function createImportTray(deps: ImportTrayDeps): ImportTray {
    const entries = new Map<string, TrayEntry>();
    const tray: Tray = {
        ...deps,
        entries,
        memory: createReadMemory(),
        pushes: createRowPushes((id) => entries.get(id)?.row),
    };

    return {
        add: (documents, door, origin) => {
            for (const document of documents) {
                const row = blankRow(document);
                const reading = new AbortController();
                const entry = { ...document, door, origin, row, reading };

                entries.set(row.id, entry);
                tray.pushes.changed(row.id);
                start(tray, entry);
            }
        },
        rows: () => [...entries.values()].map((entry) => entry.row),
        entry: (id) => entries.get(id),
        update: (id, patch) => {
            update(tray, id, patch);
        },
        read: (entry) => readEntry(tray, entry),
        unread: tray.memory.drop,
        reread: (id) => {
            const entry = entries.get(id);

            if (entry !== undefined) {
                update(tray, id, { state: 'reading', problem: null });
                tray.memory.drop(id);
                start(tray, entry);
            }
        },
        forget: (ids) => {
            forget(tray, ids);
        },
        forgetIdle: () => {
            forget(tray, [...entries.keys()]);
        },
        subscribe: tray.pushes.subscribe,
    };
}

function update(tray: Tray, id: string, patch: Partial<ImportRow>): void {
    const entry = tray.entries.get(id);

    if (entry !== undefined) {
        entry.row = { ...entry.row, ...patch };
        tray.pushes.changed(id);
    }
}

function drop(tray: Tray, entry: TrayEntry): void {
    entry.reading.abort();
    tray.memory.drop(entry.row.id);
    tray.entries.delete(entry.row.id);
    tray.pushes.gone(entry.row.id);
}

function forget(tray: Tray, ids: readonly string[]): void {
    for (const id of ids) {
        const entry = tray.entries.get(id);

        if (entry !== undefined && entry.row.state !== 'running') {
            drop(tray, entry);
        }
    }
}

async function readEntry(tray: Tray, entry: TrayEntry): Promise<DocumentRead> {
    const kept = tray.memory.take(entry.row.id);

    if (kept !== undefined) {
        return kept;
    }

    return tray.readers.read(entry.source, entry.door.scope, entry.reading.signal);
}

/** A document known to be refused is not read; any other is, when a reader is free. */
function start(tray: Tray, entry: TrayEntry): void {
    if (entry.problem !== undefined) {
        return;
    }

    void settleRead(tray, entry).catch((error: unknown) => {
        if (!(error instanceof ImportCancelledError)) {
            tray.logger.log('error', `a document could not be read: ${String(error)}`);
            update(tray, entry.row.id, {
                state: 'unreadable',
                problem: { code: 'failed', detail: 'Error' },
            });
        }
    });
}

/** What each answer of a reader leaves in the list. */
async function settleRead(tray: Tray, entry: TrayEntry): Promise<void> {
    const read = await readEntry(tray, entry);
    const { id } = entry.row;

    if (entry.reading.signal.aborted) {
        return;
    }

    if ('problem' in read) {
        update(tray, id, { state: 'unreadable', problem: read.problem });

        return;
    }

    if (read.kind === 'read') {
        tray.memory.keep(id, read, entry.bytes);
        entry.arrivals = arrivalsOf(read.read);
        update(tray, id, await factsOf(tray, entry, read));

        return;
    }

    answerUnknown(tray, entry);
}

/** Inside a folder what is of nobody leaves the list; chosen by hand, it is answered. */
function answerUnknown(tray: Tray, entry: TrayEntry): void {
    if (entry.chosen) {
        update(tray, entry.row.id, { state: 'unreadable', problem: { code: 'unknown' } });

        return;
    }

    drop(tray, entry);
}

async function factsOf(
    tray: Tray,
    entry: TrayEntry,
    { format: id, read }: Extract<DocumentRead, { kind: 'read' }>,
): Promise<Partial<ImportRow>> {
    const format = tray.formats.find((listed) => listed.id === id);

    if (format === undefined) {
        return { state: 'unreadable', problem: { code: 'unknown' } };
    }

    return {
        state: 'ready',
        name: read.name,
        format: format.label,
        holds: holdsOf(format, read),
        here: await isHere(entry.origin.root, entry.door, arrivalsOf(read)),
        notes: notesOf(read, entry.door.scope, tray),
    };
}
