import type { PropsWithChildren } from 'react';

import { useTreeLine } from '../tree/tree-scope.js';
import { RowChevron } from './RowChevron.js';

/**
 * For a line of a flat tree that has branches: the box of what the line names, stepped in by its
 * level and led by the chevron of a branch. What stands before it, a checkbox, keeps one column
 * whatever the level.
 */
export function TreeRowIndent({ children }: PropsWithChildren) {
    const line = useTreeLine();

    return (
        <span
            className="flex h-full min-w-0 flex-1 items-center gap-gap-control"
            data-level={String(line.level)}
            data-part="row-indent"
        >
            <RowChevron className="-me-0.5 size-icon-md" />
            {children}
        </span>
    );
}
