import type { ComponentType } from 'react';

import type { FlatKind, FlatRow } from '../../lib/flat-row.js';
import { ConflictAbsentRow } from './ConflictAbsentRow.js';
import { ConflictBandRow } from './ConflictBandRow.js';
import { ConflictChosenRow } from './ConflictChosenRow.js';
import { ConflictFoldRow } from './ConflictFoldRow.js';
import { ConflictKeptRow } from './ConflictKeptRow.js';
import { ConflictPartRow } from './ConflictPartRow.js';
import { ConflictRemovedRow } from './ConflictRemovedRow.js';
import { ConflictSideRow } from './ConflictSideRow.js';
import { ConflictTextRow } from './ConflictTextRow.js';

type RowProps<Kind extends FlatKind> = { row: FlatRow<Kind>; onOpen: (fold: string) => void };

type RowViews = { [Kind in FlatKind]: ComponentType<RowProps<Kind>> };

const ROW_VIEWS: RowViews = {
    absent: ConflictAbsentRow,
    band: ConflictBandRow,
    chosen: ConflictChosenRow,
    fold: ConflictFoldRow,
    kept: ConflictKeptRow,
    line: ConflictTextRow,
    part: ConflictPartRow,
    removed: ConflictRemovedRow,
    side: ConflictSideRow,
};

type ConflictFlatRowProps = {
    row: FlatRow | undefined;
    onOpen: (fold: string) => void;
};

/** Draws a row with the component of its kind. */
export function ConflictFlatRow({ row, onOpen }: ConflictFlatRowProps) {
    if (row === undefined) {
        return null;
    }

    return <ConflictRowOfKind onOpen={onOpen} row={row} />;
}

function ConflictRowOfKind<Kind extends FlatKind>({ row, onOpen }: RowProps<Kind>) {
    const View: ComponentType<RowProps<Kind>> = ROW_VIEWS[row.kind];

    return <View onOpen={onOpen} row={row} />;
}
