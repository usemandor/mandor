import { type PropsWithChildren, useRef } from 'react';

import { usePointerDrag } from '../../hooks/usePointerDrag.js';
import { useWritingDirection } from '../../hooks/useWritingDirection.js';
import { splitAxisOf } from '../split/split-axis.js';
import { resizableColumn } from './table-columns.js';
import { useTableContext } from './table-context.js';

type TableHeaderCellProps = PropsWithChildren<{
    className?: string | undefined;
    /** The id of the column it names, among the columns of its table. */
    column: string;
}>;

/**
 * The name of a column, and the edge that stretches it. A fixed column carries no name a
 * person reads and no line beside it, only what a screen reader needs.
 */
export function TableHeaderCell({ children, className, column }: TableHeaderCellProps) {
    const table = useTableContext();
    const fixed = table.columns.find((each) => each.id === column)?.kind === 'fixed';

    return (
        <th
            className={className}
            data-column={column}
            data-lead={fixed || undefined}
            data-part="table-header-cell"
            scope="col"
        >
            <span className="min-w-0 truncate font-semibold">{children}</span>
            <TableResizeEdge column={column} />
        </th>
    );
}

/**
 * The right edge of a column: grab it and the edge follows the pointer, the column on each side
 * trading the width between them. The last column has none: its edge is the frame.
 */
function TableResizeEdge({ column }: { column: string }) {
    const table = useTableContext();
    const lastX = useRef(0);
    const axis = splitAxisOf('row', useWritingDirection());
    const drag = usePointerDrag((event, cell) => {
        table.resize({
            deltaX: axis.pointOf(event) - lastX.current,
            id: column,
            width: cell.getBoundingClientRect().width,
        });
        lastX.current = axis.pointOf(event);
    });

    if (!resizableColumn(table.columns, column)) {
        return null;
    }

    return (
        <span
            aria-hidden="true"
            data-part="table-resize"
            {...drag}
            onPointerDown={(event) => {
                event.preventDefault();
                lastX.current = axis.pointOf(event);
                drag.onPointerDown(event);
            }}
        />
    );
}
