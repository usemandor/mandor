import type { ConflictDetail, ConflictPart, ConflictRow } from '@mandor/ipc';

import { type BlockPlace, type Block, chosenBlock, openBlock } from './block-rows.js';
import { type Choice, drawnParts, type Picked, pickOf } from './clashes.js';
import type { FlatRow } from './flat-row.js';
import { foldRuns } from './fold-runs.js';
import { matchesResult, plainRows } from './result-rows.js';

/** How the file is being looked at. */
export type FileView = {
    picked: Picked;
    resultView: boolean;
    resolved: boolean;
    /** The hidden stretches the person opened. */
    opened: ReadonlySet<string>;
};

function blockOf(clash: Choice, place: BlockPlace, view: FileView): Block {
    const pick = pickOf(clash.units, view.picked);

    if (pick === undefined && !view.resultView && !view.resolved) {
        return openBlock(clash, place);
    }

    return chosenBlock(clash, pick, pick !== undefined && !view.resolved, place);
}

function lineRows(
    row: Extract<ConflictRow, { line: unknown }>,
    { key, at }: BlockPlace,
    view: FileView,
): Block {
    const added = row.merged === true && !view.resultView;

    return { rows: [{ kind: 'line', key, line: row.line, at, added }], taken: 1 };
}

function rowsOfPart(part: ConflictPart, view: FileView): FlatRow[] {
    const runs = foldRuns(part.rows);
    const rows: FlatRow[] = [{ kind: 'part', key: part.name, name: part.name }];
    let at = 1;
    let hiddenUntil = 0;

    for (const [index, row] of part.rows.entries()) {
        const place = { key: `${part.name}:${String(index)}`, part: part.name, at };
        const run = runs.get(index);
        const block = 'units' in row ? blockOf(row, place, view) : lineRows(row, place, view);

        at += block.taken;

        if (run !== undefined && !view.opened.has(place.key)) {
            rows.push({ kind: 'fold', key: `${place.key}:fold`, fold: place.key, count: run });
            hiddenUntil = index + run;
        }

        if (index >= hiddenUntil) {
            rows.push(...block.rows);
        }
    }

    return rows;
}

/** The whole file as the rows to draw, top to bottom. */
export function conflictRows(detail: ConflictDetail, view: FileView): FlatRow[] {
    // The result is what will be written: when the blocks would not say exactly that, it shows bare.
    if (view.resultView && !matchesResult(detail, view.picked)) {
        return plainRows(detail.result);
    }

    return drawnParts(detail).flatMap((part) => rowsOfPart(part, view));
}

/** Where the first place to answer sits, to open the file on it. */
export function firstClashAt(rows: readonly FlatRow[]): number {
    return rows.findIndex((row) => row.kind === 'band' || row.kind === 'chosen');
}
