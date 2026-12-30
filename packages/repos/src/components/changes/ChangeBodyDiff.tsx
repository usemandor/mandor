import type { PropsWithChildren } from 'react';

/** The place of the difference in the body of a change. */
export function ChangeBodyDiff({ children }: PropsWithChildren) {
    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-part="change-body-diff">
            {children}
        </div>
    );
}
