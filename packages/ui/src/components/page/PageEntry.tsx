import { useContext, useId, useMemo, type PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { PageEntryContext, PageShapeContext, type PageShape } from './page-shape.js';

const ENTRY: Record<PageShape, string> = {
    list: 'h-16 flex-nowrap px-3',
    grid: 'flex-wrap content-start rounded-panel border border-border-subtle p-4',
};

type PageEntryProps = PropsWithChildren<{
    /** The `data-part` of this kind of entry: the page names what it lists. */
    part: string;
    /** The one that is open now. */
    active: boolean;
}>;

/**
 * One thing a page lists, as a row or as a card by the shape of the list it sits in. The parts
 * inside are written in the order of a row, and a card puts the menu beside the icon and the
 * datum and the verb on a line of their own, at the foot.
 */
export function PageEntry({ active, children, part }: PageEntryProps) {
    const shape = useContext(PageShapeContext);
    const nameId = useId();
    const entry = useMemo(() => ({ shape, nameId }), [shape, nameId]);

    return (
        <PageEntryContext value={entry}>
            <li
                aria-labelledby={nameId}
                className={cn('flex min-w-0 items-center hover:veil', ENTRY[shape])}
                data-active={active}
                data-part={part}
            >
                {children}
            </li>
        </PageEntryContext>
    );
}
