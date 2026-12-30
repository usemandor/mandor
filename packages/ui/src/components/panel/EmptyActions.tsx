import type { PropsWithChildren } from 'react';

/** What can be done from an empty region: one `EmptyAction` or `EmptyHint` under the other. */
export function EmptyActions({ children }: PropsWithChildren) {
    return (
        <div className="flex min-w-0 flex-col" data-part="empty-actions">
            {children}
        </div>
    );
}
