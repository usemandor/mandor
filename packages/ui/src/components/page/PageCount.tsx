import type { PropsWithChildren } from 'react';

/** How many entries show, at the foot of them, announced as the filter changes it. */
export function PageCount({ children }: PropsWithChildren) {
    return (
        <p
            className="mt-3 text-xs text-text-secondary tabular"
            data-part="page-count"
            role="status"
        >
            {children}
        </p>
    );
}
