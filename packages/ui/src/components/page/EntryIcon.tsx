import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { usePageEntry, type PageShape } from './page-shape.js';

const PLACE: Record<PageShape, string> = {
    list: 'w-6 justify-center',
    grid: 'order-1 flex-1',
};

const TONES = {
    accent: 'text-text-accent',
    quiet: 'text-text-secondary',
} as const;

type EntryIconProps = PropsWithChildren<{ tone?: keyof typeof TONES | undefined }>;

/** The mark of an entry, on no ground of its own. */
export function EntryIcon({ children, tone = 'quiet' }: EntryIconProps) {
    const { shape } = usePageEntry();

    return (
        <span
            aria-hidden="true"
            className={cn('flex shrink-0 items-center', PLACE[shape], TONES[tone])}
            data-part="entry-icon"
        >
            {children}
        </span>
    );
}
