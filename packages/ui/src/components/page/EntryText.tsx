import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { usePageEntry, type PageShape } from './page-shape.js';

const PLACE: Record<PageShape, string> = {
    list: 'ms-4 flex-1',
    grid: 'order-3 mt-3 basis-full',
};

/** The name of an entry and the line under it. */
export function EntryText({ children }: PropsWithChildren) {
    const { shape } = usePageEntry();

    return (
        <div className={cn('flex min-w-0 flex-col', PLACE[shape])} data-part="entry-text">
            {children}
        </div>
    );
}
