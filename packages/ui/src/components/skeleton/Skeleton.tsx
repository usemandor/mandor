import { cn } from '../../lib/cn.js';

const WIDTHS = {
    third: 'w-1/3',
    'two-fifths': 'w-2/5',
    half: 'w-1/2',
    'two-thirds': 'w-2/3',
    'three-quarters': 'w-3/4',
} as const;

type SkeletonProps = { width: keyof typeof WIDTHS };

/** The shape of a line of text that is on its way, as far along its place as the line would run. */
export function Skeleton({ width }: SkeletonProps) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'h-2 shrink-0 rounded-sm bg-surface-control motion-safe:animate-pulse',
                WIDTHS[width],
            )}
            data-part="skeleton"
        />
    );
}
