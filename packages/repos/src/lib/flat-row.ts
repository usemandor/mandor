import type { ConflictLine, ConflictPick } from '@mandor/ipc';

export type ClashSide = 'ours' | 'theirs';

/** What a side did to the place in question. */
export type SideDeed = 'edited' | 'deleted';

/** What each kind of row of the drawn file carries. */
type RowData = {
    part: { name: string };
    line: { line: ConflictLine; at: number; added: boolean };
    fold: { fold: string; count: number };
    band: { side: ClashSide; deed: SideDeed; units: string[]; canBoth: boolean; part: string };
    side: { side: ClashSide; line: ConflictLine; at: number };
    absent: { side: ClashSide; deed: SideDeed };
    /** What stays of a place when the pick takes it away. */
    removed: { part: string };
    chosen: {
        pick: ConflictPick | undefined;
        units: string[];
        part: string;
        changeable: boolean;
    };
    kept: { pick: ConflictPick | undefined; line: ConflictLine; at: number };
};

export type FlatKind = keyof RowData;

/** One row of the file as it is drawn: the whole file is a flat list, so only what shows is painted. */
export type FlatRow<Kind extends FlatKind = FlatKind> = {
    [Each in Kind]: { kind: Each; key: string } & RowData[Each];
}[Kind];
