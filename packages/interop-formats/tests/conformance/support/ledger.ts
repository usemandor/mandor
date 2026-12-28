import {
    workspaceDataInScope,
    workspaceOutline,
    type Degradation,
    type InteropFormat,
    type OutlineNode,
    type WorkspaceData,
} from '@mandor/interop-core';
import type { WorkspaceKind } from '@mandor/schema';

import { keyedChanges, type Change } from './keyed-differences.js';
import { declares, type LossRow } from './loss-path.js';
import { chainTo, entityIdOf } from './outline-place.js';
import { readBackWithLosses, scopeOf } from './read-back.js';
import { withoutSecretValues } from './without-secrets.js';

/** What a ledger finds wrong, each as the lines a person would read to fix it. */
export type LedgerFindings = {
    /** A difference no row names: the format lost something and said nothing. */
    undeclared: string[];
    /** A row no difference needs: a loss declared that does not happen. */
    unneeded: string[];
    /** A row whose note the format does not declare, or whose degradation the import never said. */
    unsaid: string[];
    /** A difference only notes declare, and none of them shown where it belongs in the outline. */
    unshown: string[];
};

/** Every word of the notes a format declares: a note of a level, of a kind, of a request. */
function wordsOf(value: unknown): string[] {
    if (typeof value === 'string') {
        return [value];
    }

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return [];
    }

    return Object.values(value).flatMap(wordsOf);
}

/** The notes a format declares, in its two tables; naming the settings it keeps declares the rest lost. */
function declaredNotes(format: InteropFormat): Set<string> {
    const notes = new Set(wordsOf({ unwritten: format.unwritten, unkept: format.unkept }));

    if (format.unkept.request?.settingsKept !== undefined) {
        notes.add('settingsDropped');
    }

    if (format.unkept.writesScripts !== undefined) {
        notes.add('scriptsNotCarried');
    }

    return notes;
}

function shownIn(node: OutlineNode): string[] {
    return [
        ...(node.reason === undefined || node.reason === '' ? [] : [node.reason]),
        ...(node.unkept ?? []),
        ...node.children.flatMap(shownIn),
    ];
}

function isSaid(row: LossRow, degradations: readonly Degradation[]): boolean {
    return 'degradation' in row && degradations.some(({ code }) => code === row.degradation);
}

function unsaidBy(
    format: InteropFormat,
    rows: readonly LossRow[],
    degradations: readonly Degradation[],
): string[] {
    const declared = declaredNotes(format);

    return rows
        .filter((row) =>
            'note' in row
                ? !declared.has(row.note)
                : 'degradation' in row && !isSaid(row, degradations),
        )
        .map((row) => String(row.path));
}

/** A difference, with the piece of the sample it was found in. */
type Found = { change: Change; piece: WorkspaceData };

/** What a node says of itself, not of what hangs from it. */
function ownNotes(node: OutlineNode): string[] {
    return [
        ...(node.reason === undefined || node.reason === '' ? [] : [node.reason]),
        ...(node.unkept ?? []),
    ];
}

/**
 * The notes the person reads where a difference belongs: on the node of the entity it is in and
 * under it, and on what holds that node, since what a level holds moves down to what hangs from
 * it, the settings of the workspace included. A difference above every entity, or in a layout
 * with no tree, belongs to the whole piece.
 */
function notesAt(format: InteropFormat, { change, piece }: Found): Set<string> {
    const nodes = workspaceOutline(piece, format.unwritten, format.unkept);
    const id = entityIdOf(change.path, piece);
    const chain = id === undefined ? [] : chainTo(nodes, id);
    const target = chain.at(-1);

    if (target === undefined) {
        return new Set(nodes.flatMap(shownIn));
    }

    const above = [...chain.slice(0, -1), ...nodes.filter(({ kind }) => kind === 'settings')];

    return new Set([...shownIn(target), ...above.flatMap(ownNotes)]);
}

type NoteRow = Extract<LossRow, { note: unknown }>;

function isNoteRow(lossRow: LossRow): lossRow is NoteRow {
    return 'note' in lossRow;
}

/**
 * Each difference that only notes declare, none of them shown where it belongs. One that a
 * degradation declares is said by the import when it reads the file back.
 */
function unshownBy(
    format: InteropFormat,
    rows: readonly LossRow[],
    found: readonly Found[],
): string[] {
    return found.flatMap((each) => {
        const declaring = rows.filter((lossRow) => declares(lossRow, each.change));
        const noted = declaring.filter(isNoteRow);

        if (noted.length === 0 || noted.length < declaring.length) {
            return [];
        }

        const shown = notesAt(format, each);

        return noted.some(({ note }) => shown.has(note))
            ? []
            : [`${noted.map(({ note }) => note).join(' | ')} at ${each.change.path}`];
    });
}

/**
 * What the app writes of a sample in one go: the workspace whole for a format that carries it, and
 * for a specification the one collection each of its doors opens on, cut the way that door cuts it.
 */
function exportsOf(format: InteropFormat, sample: WorkspaceData): WorkspaceData[] {
    if (scopeOf(format) === 'workspace') {
        return [sample];
    }

    return sample.collections.map((collection) =>
        workspaceDataInScope({ ...sample, collections: [collection] }, 'collection', format.beside),
    );
}

/** What a side holds at a place, short enough for a line of a report. */
function shortOf(value: unknown): string {
    const text = value === undefined ? 'nothing' : JSON.stringify(value);

    return text.length > 90 ? `${text.slice(0, 90)}…` : text;
}

/** A difference as the report says it: where, and what each side holds there. */
function toldAs({ path, was, now }: Change): string {
    return `${path}  ${shortOf(was)} => ${shortOf(now)}`;
}

/** How a workspace is laid out for the comparison: as it is, unless the format has no tree to keep. */
export type LedgerView = (data: WorkspaceData) => unknown;

function asItIs(data: WorkspaceData): WorkspaceData {
    return data;
}

/** A format in an app that lists it, with what the format declares to lose there. */
export type LedgerCase = { format: InteropFormat; app: WorkspaceKind; rows: readonly LossRow[] };

/**
 * The sample written with a format, read back, and every difference set against the rows that
 * declare it: each difference by a row, each row by a difference, each note by the format, and
 * each note shown to the person on the node it belongs to.
 */
export async function ledgerOf(
    { format, app, rows }: LedgerCase,
    sample: WorkspaceData,
    view: LedgerView = asItIs,
): Promise<LedgerFindings> {
    const pieces = exportsOf(format, sample);
    const reads = await Promise.all(
        pieces.map(async (piece) => ({
            piece,
            read: await readBackWithLosses(format, app, piece),
        })),
    );
    const found: Found[] = reads.flatMap(({ piece, read }) =>
        keyedChanges(view(withoutSecretValues(piece)), view(withoutSecretValues(read.data))).map(
            (change) => ({ change, piece }),
        ),
    );

    return {
        undeclared: found
            .filter(({ change }) => !rows.some((lossRow) => declares(lossRow, change)))
            .map(({ change }) => toldAs(change)),
        unneeded: rows
            .filter((lossRow) => !found.some(({ change }) => declares(lossRow, change)))
            .map((lossRow) => String(lossRow.path)),
        unsaid: unsaidBy(
            format,
            rows,
            reads.flatMap(({ read }) => read.degradations),
        ),
        unshown: unshownBy(format, rows, found),
    };
}
