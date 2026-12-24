import { CheckIcon } from '@mandor/icons';

import { cn } from '../../lib/cn.js';
import { Button } from '../button/Button.js';
import { usePageEntry, type PageShape } from './page-shape.js';

const PLACE: Record<PageShape, string> = {
    list: 'ms-3 w-19',
    grid: 'order-5 mt-3',
};

type EntryOpenProps = {
    /** The entry is the open one: it says so, and offers no way in. */
    open: boolean;
    openLabel: string;
    openedLabel: string;
    onOpen: () => void;
};

/** The way into an entry, or the word that says the reader is already there. */
export function EntryOpen({ open, openLabel, openedLabel, onOpen }: EntryOpenProps) {
    const { shape } = usePageEntry();

    return (
        // band-policy: a slot of one entry, as tall as its button so the open one measures the same.
        <div
            className={cn('flex h-control shrink-0 items-center justify-center', PLACE[shape])}
            data-part="entry-open"
        >
            <OpenedMark open={open} openedLabel={openedLabel} />
            <OpenButton onOpen={onOpen} open={open} openLabel={openLabel} />
        </div>
    );
}

function OpenedMark({ open, openedLabel }: Pick<EntryOpenProps, 'open' | 'openedLabel'>) {
    if (!open) {
        return null;
    }

    return (
        <span className="flex items-center gap-gap-icon-text text-sm whitespace-nowrap text-text-secondary">
            <CheckIcon size="sm" />
            {openedLabel}
        </span>
    );
}

function OpenButton({ open, openLabel, onOpen }: Omit<EntryOpenProps, 'openedLabel'>) {
    const { nameId } = usePageEntry();

    if (open) {
        return null;
    }

    return (
        <Button aria-describedby={nameId} className="w-full" onClick={onOpen}>
            {openLabel}
        </Button>
    );
}
