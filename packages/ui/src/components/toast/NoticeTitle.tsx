import type { PropsWithChildren } from 'react';

type NoticeTitleProps = PropsWithChildren<{
    /** How many times it happened; once says nothing. */
    count: number;
}>;

/**
 * The first line, in the band the glyph, the action and the way out stand centred on. It cuts at
 * two lines; the count stands after it and is never cut with it.
 */
export function NoticeTitle({ children, count }: NoticeTitleProps) {
    return (
        <div className="my-1 flex items-start gap-gap-icon-text" data-part="notice-title">
            <div className="line-clamp-2 min-w-0 text-sm break-words text-text-primary">
                {children}
            </div>
            <NoticeCount count={count} />
        </div>
    );
}

function NoticeCount({ count }: { count: number }) {
    if (count <= 1) {
        return null;
    }

    return (
        <span
            className="shrink-0 text-xs text-text-secondary"
            data-part="notice-count"
        >{`×${String(count)}`}</span>
    );
}
