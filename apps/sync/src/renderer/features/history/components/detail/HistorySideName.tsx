import type { PropsWithChildren } from 'react';

/** The name of a side of a send, ahead of the sections of its strip. */
export function HistorySideName({ children }: PropsWithChildren) {
    return (
        <span
            aria-hidden="true"
            className="shrink-0 text-xs font-semibold text-text-secondary"
            data-part="history-side-name"
        >
            {children}
        </span>
    );
}
