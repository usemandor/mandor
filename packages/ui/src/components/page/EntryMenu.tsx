import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { usePageEntry, type PageShape } from './page-shape.js';

const PLACE: Record<PageShape, string> = {
    list: 'ms-3',
    grid: 'order-2',
};

/** The rest of what can be done with an entry, behind its own button. */
export function EntryMenu({ children }: PropsWithChildren) {
    const { shape } = usePageEntry();

    return (
        <div className={cn('flex shrink-0 items-center', PLACE[shape])} data-part="entry-menu">
            {children}
        </div>
    );
}
