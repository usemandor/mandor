import type { PropsWithChildren } from 'react';

/**
 * Where everything an empty region says stands: one column in the middle of it, its lines sharing
 * the same left edge, so glyphs fall under glyphs and words under words.
 */
export function EmptyArea({ children }: PropsWithChildren) {
    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto p-pad-panel"
            data-part="empty-area"
        >
            <div className="flex max-w-90 min-w-0 flex-col gap-gap-group">{children}</div>
        </div>
    );
}
