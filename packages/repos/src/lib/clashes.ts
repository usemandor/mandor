import type {
    ConflictDetail,
    ConflictLine,
    ConflictPart,
    ConflictPick,
    ConflictRow,
} from '@mandor/ipc';

/** A place of a file where a side has to be picked. */
export type Choice = Extract<ConflictRow, { units: string[] }>;

/** The picks that stand, by unit. */
export type Picked = Readonly<Record<string, ConflictPick>>;

const KEPT: Record<ConflictPick, (clash: Choice) => ConflictLine[]> = {
    ours: (clash) => clash.ours,
    theirs: (clash) => clash.theirs,
    both: (clash) => [...clash.ours, ...clash.theirs],
};

/** The lines a pick leaves in the file. */
export function keptBy(clash: Choice, pick: ConflictPick): ConflictLine[] {
    return KEPT[pick](clash);
}

/** One side deleted the file: the whole of what is left is a single place to answer. */
function wholeFile(detail: ConflictDetail): ConflictPart {
    const left = detail.parts.flatMap((part) =>
        part.rows.flatMap((row) => ('line' in row ? [row.line] : [])),
    );
    const sides = { ours: left, theirs: left, ...(detail.gone && { [detail.gone]: [] }) };
    const clash: Choice = { units: detail.units.map((unit) => unit.id), ...sides, canBoth: false };

    return { name: 'file', rows: [clash] };
}

/** The parts the file is drawn with. */
export function drawnParts(detail: ConflictDetail): ConflictPart[] {
    return detail.gone === undefined ? detail.parts : [wholeFile(detail)];
}

export function clashesOf(detail: ConflictDetail): Choice[] {
    return drawnParts(detail).flatMap((part) =>
        part.rows.flatMap((row) => ('units' in row ? [row] : [])),
    );
}

/** The one pick every unit of a place has; none while any of them waits. */
export function pickOf(units: readonly string[], picked: Picked): ConflictPick | undefined {
    const first = picked[units[0] ?? ''];

    return units.every((unit) => picked[unit] === first) ? first : undefined;
}

/** How many places still wait for a side. */
export function missingIn(detail: ConflictDetail, picked: Picked): number {
    return clashesOf(detail).filter((clash) => pickOf(clash.units, picked) === undefined).length;
}
