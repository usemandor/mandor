import type { PropsWithChildren } from 'react';

/** The column of what a notice says: its title, and under it what there is to add. */
export function NoticeText({ children }: PropsWithChildren) {
    return (
        <div className="flex min-w-0 flex-1 flex-col" data-part="notice-text">
            {children}
        </div>
    );
}
