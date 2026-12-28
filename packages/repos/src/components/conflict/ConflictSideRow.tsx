import { DiffGutter, DiffLine, type DiffTone } from '@mandor/ui';

import type { ClashSide, FlatRow } from '../../lib/flat-row.js';
import { LineText } from '../view/LineText.js';

const TONES: Readonly<Record<ClashSide, DiffTone>> = { ours: 'mine', theirs: 'theirs' };

type ConflictSideRowProps = { row: FlatRow<'side'> };

/** A line of one side of a clash. */
export function ConflictSideRow({ row }: ConflictSideRowProps) {
    return (
        <DiffLine tone={TONES[row.side]}>
            <DiffGutter>{row.at}</DiffGutter>
            <LineText line={row.line} />
        </DiffLine>
    );
}
