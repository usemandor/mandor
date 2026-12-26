import { Checkbox, RowLabel, TreeRow } from '@mandor/ui';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import-rows-store.js';
import type { DocumentLine } from '../../lib/document-lines.js';
import { groupMark } from '../../lib/group-mark.js';
import { LineMark } from '../../../sheet/components/list/LineMark.js';

/** How the checkbox of a group and its line say how much of it is in. */
const MARKS = {
    all: { box: true, line: true },
    none: { box: false, line: false },
    some: { box: 'indeterminate', line: 'mixed' },
} as const;

/** The head of the documents of one format, whose checkbox takes them all in or out. */
export function FormatRow({ documents, name }: DocumentLine) {
    const unchecked = useStore(importRowsStore, (state) => state.unchecked);
    const toggle = useStore(importRowsStore, (state) => state.toggle);
    const { box, line } = MARKS[groupMark(documents, unchecked)];

    return (
        <TreeRow checked={line}>
            <LineMark>
                <Checkbox
                    checked={box}
                    label={name}
                    onCheckedChange={() => {
                        toggle(documents);
                    }}
                    onClick={(event) => {
                        event.stopPropagation();
                    }}
                />
            </LineMark>
            <RowLabel className="font-semibold">{name}</RowLabel>
        </TreeRow>
    );
}
