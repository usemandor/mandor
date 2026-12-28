import { DiffGutter, DiffLine } from '@mandor/ui';

import type { FlatRow } from '../../lib/flat-row.js';
import { LineText } from '../view/LineText.js';

const EDGES = {
    ours: 'bg-solid-info',
    theirs: 'bg-text-iris',
    both: 'bg-solid-info',
    none: 'bg-solid-info',
} as const;

type ConflictKeptRowProps = { row: FlatRow<'kept'> };

/** A line that stays, with the bar of the side it came from laid over its edge: its text starts
 * where the text of every other line does. */
export function ConflictKeptRow({ row }: ConflictKeptRowProps) {
    return (
        <div className="relative" data-part="conflict-kept-row">
            <span
                aria-hidden="true"
                className={`absolute inset-y-0 start-0 w-0.75 ${EDGES[row.pick ?? 'none']}`}
            />
            <DiffLine>
                <DiffGutter>{row.at}</DiffGutter>
                <LineText line={{ ...row.line, mark: undefined }} />
            </DiffLine>
        </div>
    );
}
