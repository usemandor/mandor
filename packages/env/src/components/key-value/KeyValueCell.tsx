import { Tooltip } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import type { KeyValueCell as KeyValueCellName } from './key-value-line.js';

type KeyValueCellProps = PropsWithChildren<{
    column: KeyValueCellName;
    /** What the cell reads, told whole under the pointer while its line cuts it; none if hidden. */
    text: string | undefined;
}>;

/**
 * A cell of a pair. At rest its text is one line, and what does not fit ends in an ellipsis: the
 * pointer reads it whole, and the focus opens the cell over as many lines as it takes.
 */
export function KeyValueCell({ children, column, text }: KeyValueCellProps) {
    const cell = (
        <td data-kv-cell={column} data-part="key-value-cell">
            {children}
        </td>
    );

    if (text === undefined) {
        return cell;
    }

    return (
        <Tooltip content={text} whenCut>
            {cell}
        </Tooltip>
    );
}
