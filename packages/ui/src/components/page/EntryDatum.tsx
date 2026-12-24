import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { usePageEntry, type PageShape } from './page-shape.js';

/** The column a datum takes in a row: a date reads against the end, a state from the start. */
const COLUMNS = {
    date: 'w-39 justify-end',
    state: 'w-32',
} as const;

const PLACE: Record<PageShape, string> = {
    list: 'ms-3 shrink-0 @max-page-narrow:hidden',
    grid: 'order-4 mt-3 h-control flex-1',
};

type EntryDatumProps = PropsWithChildren<{ column: keyof typeof COLUMNS }>;

/** The one fact of an entry that changes on its own. A narrow page drops it from its rows. */
export function EntryDatum({ children, column }: EntryDatumProps) {
    const { shape } = usePageEntry();

    return (
        <div
            className={cn(
                'flex min-w-0 items-center gap-gap-icon-text text-sm text-text-secondary tabular',
                shape === 'list' && COLUMNS[column],
                PLACE[shape],
            )}
            data-part="entry-datum"
        >
            {children}
        </div>
    );
}
