import { cn } from '../../lib/cn.js';

type SkeletonProps = {
    /** The size and the corners of what it stands for: a word, a glyph, an initial, a button. */
    className: string;
};

/**
 * The figure of one thing that is on its way. A place that is being read is drawn with the same
 * rows and cards it will have, and one of these where each word, glyph or button will be.
 */
export function Skeleton({ className }: SkeletonProps) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'block shrink-0 rounded-lg bg-surface-control-active motion-safe:animate-pulse',
                className,
            )}
            data-part="skeleton"
        />
    );
}
