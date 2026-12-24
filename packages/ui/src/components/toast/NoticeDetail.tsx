import type { PropsWithChildren } from 'react';

/** What there is to add under the title, in grey, cut at three lines. */
export function NoticeDetail({ children }: PropsWithChildren) {
    return (
        <div
            className="line-clamp-3 text-xs break-words text-text-secondary"
            data-part="notice-detail"
        >
            {children}
        </div>
    );
}
