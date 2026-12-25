import type { ImportRow } from '@mandor/ipc';

import type { DocumentGroup } from './document-groups.js';

/** One line of the list of documents: what draws it, and the documents marking it takes. */
export type DocumentLine = {
    kind: 'document' | 'format' | 'torn' | 'unreadable-group';
    id: string;
    level: 1 | 2;
    /** What it is called, which only the head of a format reads from here. */
    name: string;
    documents: readonly string[];
};

type ById = Readonly<Record<string, ImportRow>>;

const NOTHING: readonly string[] = [];

/** A text as the filter compares it: letter case and accents do not tell two names apart. */
function folded(text: string): string {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

/** Which of its two names a document goes by: the file's until the document told its own. */
const CALLED: Record<ImportRow['state'], 'file' | 'name'> = {
    reading: 'file',
    unreadable: 'file',
    ready: 'name',
    waiting: 'name',
    running: 'name',
    done: 'name',
    failed: 'name',
};

/** The heads of the groups no format names: what is still unread has none. */
const PLAIN_HEADS: Record<'reading' | 'unreadable', readonly DocumentLine[]> = {
    reading: [],
    unreadable: [
        {
            kind: 'unreadable-group',
            id: 'unreadable',
            level: 1,
            name: '',
            documents: [],
        },
    ],
};

/** What a document is called in the list. */
export function documentName(row: ImportRow): string {
    return row[CALLED[row.state]];
}

function matching(ids: readonly string[], byId: ById, filter: string): ImportRow[] {
    const wanted = folded(filter);

    return ids.flatMap((id) => {
        const row = byId[id];

        // Nothing typed lets all through without folding a thousand names on every change.
        const named =
            row !== undefined && (wanted === '' || folded(documentName(row)).includes(wanted));

        return named ? [row] : [];
    });
}

function lineOf(row: ImportRow, level: 1 | 2): DocumentLine {
    const torn = row.state === 'unreadable';

    return {
        kind: torn ? 'torn' : 'document',
        id: row.id,
        level,
        name: documentName(row),
        documents: torn ? NOTHING : [row.id],
    };
}

function headOf(group: DocumentGroup): readonly DocumentLine[] {
    if (!('format' in group)) {
        return PLAIN_HEADS[group.kind];
    }

    const { format, ids } = group;

    return [{ kind: 'format', id: `format:${format}`, level: 1, name: format, documents: ids }];
}

/** A group on screen: its head over the documents the filter lets through, or nothing. */
function linesOfGroup(group: DocumentGroup, byId: ById, filter: string): DocumentLine[] {
    const head = headOf(group);
    const level = head.length === 0 ? 1 : 2;
    const rows = matching(group.ids, byId, filter);

    if (rows.length === 0) {
        return [];
    }

    return [...head, ...rows.map((row) => lineOf(row, level))];
}

/**
 * The lines of the list of documents, group by group, keeping the documents whose name holds what
 * was typed. The head of a format still stands for all of its documents, filtered out or not.
 */
export function documentLines(
    groups: readonly DocumentGroup[],
    byId: ById,
    filter: string,
): DocumentLine[] {
    return groups.flatMap((group) => linesOfGroup(group, byId, filter));
}
