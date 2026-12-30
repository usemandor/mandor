import type { PropsWithChildren } from 'react';

import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';

/** What arrives before this is not worth a shape of it. */
const UNSEEN_MS = 150;

type SkeletonAreaProps = PropsWithChildren<{
    /**
     * What is awaited, for who hears the window. Of the areas of a page only one says it: the
     * others are the same wait.
     */
    label?: string | undefined;
}>;

/**
 * A place whose contents are on their way. Their shape is drawn once they take long enough to be
 * waited for: what arrives at once arrives without a flash of it. What does not depend on the
 * answer is drawn as it is, out of here.
 */
export function SkeletonArea({ children, label }: SkeletonAreaProps) {
    const waited = useDelayedFlag(true, UNSEEN_MS);

    return (
        <div
            aria-busy="true"
            aria-label={label}
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
            data-part="skeleton-area"
            role={label === undefined ? undefined : 'status'}
        >
            {waited && children}
        </div>
    );
}
