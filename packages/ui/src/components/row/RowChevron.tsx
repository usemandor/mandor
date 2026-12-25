import { ChevronRightIcon } from '@mandor/icons';

import { cn } from '../../lib/cn.js';
import { useTreeLine } from '../tree/tree-scope.js';

type RowChevronProps = { className: string };

/**
 * The column of the chevron of a line: what a press on it folds. It is drawn on a branch of a
 * tree that asks for chevrons and left blank on every other line, so what follows keeps one column.
 */
export function RowChevron({ className }: RowChevronProps) {
    const line = useTreeLine();

    return (
        <span
            aria-hidden
            className={cn('flex shrink-0 items-center justify-center', className)}
            data-part="row-gutter"
        >
            <ChevronMark visible={line.chevrons && line.expanded !== undefined} />
        </span>
    );
}

function ChevronMark({ visible }: { visible: boolean }) {
    if (!visible) {
        return null;
    }

    return (
        <span
            className="flex items-center text-text-secondary transition-transform duration-fast"
            data-part="tree-chevron"
        >
            <ChevronRightIcon size="sm" />
        </span>
    );
}
