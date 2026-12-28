import type { ChangedFile, HistoryEntry } from './history-entry.js';

// Control characters no name of a person carries: one opens a change, one closes its header.
const RECORD = '\x01';
const FILES = '\x02';

/** The header `parseHistory` reads, ahead of the raw list of files of each change. */
export const HISTORY_FORMAT = '%x01%H%x00%P%x00%an%x00%ae%x00%aI%x00%B%x02';

/** The ids git writes for a side that has no file. */
const NO_BLOB = /^0+$/;

/** The first of the ids git lists as the parents of a change. */
const FIRST_ID = /^[0-9a-f]+/u;

const STATUSES = new Map<string, ChangedFile['status']>([
    ['A', 'added'],
    ['D', 'deleted'],
]);

function blobOf(id: string): string | null {
    return NO_BLOB.test(id) ? null : id;
}

/** `:100644 100644 <before> <after> M` and, apart from it, the path. */
function fileOf(meta: string, path: string): ChangedFile {
    const [, , before = '', after = '', status = ''] = meta.split(' ');

    return {
        path,
        status: STATUSES.get(status) ?? 'modified',
        before: blobOf(before),
        after: blobOf(after),
    };
}

function filesOf(raw: string): ChangedFile[] {
    const parts = raw.split('\0').filter((part) => part.trim() !== '');
    const files: ChangedFile[] = [];
    // What says how a file changed comes right before its path.
    let meta: string | undefined;

    for (const part of parts) {
        if (meta === undefined) {
            meta = part.trim();
            continue;
        }

        files.push(fileOf(meta, part));
        meta = undefined;
    }

    return files;
}

function entryOf(record: string): HistoryEntry {
    const cut = record.lastIndexOf(FILES);
    const header = record.slice(0, cut).split('\0');
    const [id = '', parents = '', author = '', email = '', at = '', message = ''] = header;

    return {
        id,
        parent: FIRST_ID.exec(parents)?.[0] ?? null,
        author,
        email,
        at,
        message: message.trimEnd(),
        files: filesOf(record.slice(cut + 1)),
    };
}

/** The changes in the output of a `log` asked with `HISTORY_FORMAT`, `--raw` and `-z`. */
export function parseHistory(output: string): HistoryEntry[] {
    return output.split(RECORD).slice(1).map(entryOf);
}
