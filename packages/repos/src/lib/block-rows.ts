import type { ConflictLine, ConflictPick } from '@mandor/ipc';

import { type Choice, keptBy } from './clashes.js';
import type { ClashSide, FlatRow, SideDeed } from './flat-row.js';

/** Where a block sits: its key, the part it is in and the number of its first line. */
export type BlockPlace = { key: string; part: string; at: number };

export type Block = { rows: FlatRow[]; taken: number };

const ACROSS: Readonly<Record<ClashSide, ClashSide>> = { ours: 'theirs', theirs: 'ours' };

/** A side with nothing where the other has something is one that deleted it. */
function deedOf(lines: readonly ConflictLine[], other: readonly ConflictLine[]): SideDeed {
    return lines.length === 0 && other.length > 0 ? 'deleted' : 'edited';
}

function sideRows(side: ClashSide, clash: Choice, { key, at }: BlockPlace): FlatRow[] {
    const lines = clash[side];

    if (lines.length === 0) {
        const deed = deedOf(lines, clash[ACROSS[side]]);

        return [{ kind: 'absent', key: `${key}:${side}`, side, deed }];
    }

    return lines.map((line, index) => ({
        kind: 'side',
        key: `${key}:${side}:${String(index)}`,
        side,
        line,
        at: at + index,
    }));
}

function band(side: ClashSide, clash: Choice, { key, part }: BlockPlace): FlatRow {
    return {
        kind: 'band',
        key: `${key}:band:${side}`,
        side,
        deed: deedOf(clash[side], clash[ACROSS[side]]),
        units: clash.units,
        canBoth: clash.canBoth,
        part,
    };
}

/** A place nobody answered: both sides, one over the other, each with its way to be taken. */
export function openBlock(clash: Choice, place: BlockPlace): Block {
    return {
        rows: [
            band('ours', clash, place),
            ...sideRows('ours', clash, place),
            ...sideRows('theirs', clash, place),
            band('theirs', clash, place),
        ],
        taken: Math.max(clash.ours.length, clash.theirs.length),
    };
}

/** A place with what will stay in it: the side picked, or ours while nobody picked. */
export function chosenBlock(
    clash: Choice,
    pick: ConflictPick | undefined,
    changeable: boolean,
    { key, part, at }: BlockPlace,
): Block {
    const lines = keptBy(clash, pick ?? 'ours');
    const head: FlatRow = {
        kind: 'chosen',
        key: `${key}:chosen`,
        pick,
        units: clash.units,
        part,
        changeable,
    };
    const body: FlatRow[] = lines.map((line, index) => ({
        kind: 'kept',
        key: `${key}:kept:${String(index)}`,
        pick,
        line,
        at: at + index,
    }));
    const gone: FlatRow = { kind: 'removed', key: `${key}:gone`, part };

    return { rows: [head, ...(lines.length === 0 ? [gone] : body)], taken: lines.length };
}
