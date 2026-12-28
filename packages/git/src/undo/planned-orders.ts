import { join } from 'node:path';

import { parseYaml } from '@mandor/merge';
import { readTextOrNull } from '@mandor/store-fs';

import { blobText } from '../repo/blob-text.js';
import { blobsAt } from '../history/blobs-at.js';
import type { HistoryEntry } from '../history/history-entry.js';
import type { DiskBlobs } from './current-blobs.js';
import { mergedOrder } from './merged-order.js';
import { holderOf, type Holder } from './places-of-path.js';
import type { UndoPlan } from './undo-plan.js';

type Moves = Holder & { bring: Set<string>; drop: Set<string> };

/** Adds the key of one thing to what its list brings back or lets go. */
function noteMove(byFile: Map<string, Moves>, path: string, side: 'bring' | 'drop'): void {
    const holder = holderOf(path);

    if (holder === null) {
        return;
    }

    const moves = byFile.get(holder.file) ?? {
        ...holder,
        bring: new Set<string>(),
        drop: new Set<string>(),
    };

    moves[side].add(holder.key);
    byFile.set(holder.file, moves);
}

/** Groups by the file that keeps them the keys the plan brings back and takes away. */
function movesOf(brought: readonly string[], dropped: readonly string[]): Moves[] {
    const byFile = new Map<string, Moves>();

    for (const path of brought) {
        noteMove(byFile, path, 'bring');
    }

    for (const path of dropped) {
        noteMove(byFile, path, 'drop');
    }

    return [...byFile.values()];
}

/** The list a text keeps under `key`; null when the text cannot be read or keeps no lists. */
function listIn(text: string, key: Holder['list']): string[] | null {
    const document = parseYaml(text);

    if (document.errors.length > 0) {
        return null;
    }

    const held: unknown = document.toJS();

    // An empty text can be given a list; words or a sequence alone cannot.
    if (typeof held !== 'object' || Array.isArray(held)) {
        return null;
    }

    const list = (held as Record<string, unknown> | null)?.[key];

    return Array.isArray(list) ? list.map(String) : [];
}

function withList(text: string, key: Holder['list'], list: readonly string[]): string {
    const document = parseYaml(text);

    document.set(key, document.createNode(list));

    return document.toString({ lineWidth: 0 });
}

/** The order file as it was when the change left it untouched since, so it comes back exact. */
function untouched(entry: HistoryEntry, path: string, now: string | null): boolean {
    const file = entry.files.find((each) => each.path === path);

    return file !== undefined && now !== null && file.after === now;
}

export type OrderAsk = {
    entry: HistoryEntry;
    /** The ids git gives the text of each order file today. */
    now: DiskBlobs;
    /** The files that come back, containers included, and the ones that leave. */
    brought: readonly string[];
    dropped: readonly string[];
    /** Whether all the change is taken back, and not some of its files. */
    whole: boolean;
};

/** Today's list with what comes and goes, or null when it stays as it is or cannot be read. */
function reordered(today: string, then: string, moves: Moves): string | null {
    const current = listIn(today, moves.list);
    const kept = listIn(then, moves.list);

    // An order nobody can read costs the position and never the file the person has to repair.
    if (current === null || kept === null) {
        return null;
    }

    const order = mergedOrder(current, kept, moves);

    return order.join('\n') === current.join('\n') ? null : withList(today, moves.list, order);
}

/** The text a list of order had before the change; null when the plan already settles the file. */
async function earlierList(
    root: string,
    plan: UndoPlan,
    entry: HistoryEntry,
    file: string,
): Promise<string | null> {
    if (plan.checkout.has(file) || plan.deletes.has(file)) {
        return null;
    }

    const blob = (await blobsAt(root, entry.parent ?? entry.id, [file])).get(file);

    return blob === undefined ? null : blobText(root, blob);
}

async function orderOne(root: string, plan: UndoPlan, ask: OrderAsk, moves: Moves): Promise<void> {
    const { entry, now, whole } = ask;
    const then = await earlierList(root, plan, entry, moves.file);

    if (then === null) {
        return;
    }

    const today = plan.writes.get(moves.file) ?? (await readTextOrNull(join(root, moves.file)));
    const exact = whole && untouched(entry, moves.file, now.get(moves.file) ?? null);
    const text = today === null || exact ? then : reordered(today, then, moves);

    if (text !== null) {
        plan.writes.set(moves.file, text);
    }
}

/** Puts what comes back at its place in the lists that keep the order, and takes out the rest. */
export async function planOrders(root: string, plan: UndoPlan, ask: OrderAsk): Promise<void> {
    for (const moves of movesOf(ask.brought, ask.dropped)) {
        await orderOne(root, plan, ask, moves);
    }
}
