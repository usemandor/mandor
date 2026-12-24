import type { PropsWithChildren } from 'react';

/** What there is to add under the title, in grey. */
export function NoticeDetail({ children }: PropsWithChildren) {
    return (
        <div className="text-xs break-words text-text-secondary" data-part="notice-detail">
            {children}
        </div>
    );
}
