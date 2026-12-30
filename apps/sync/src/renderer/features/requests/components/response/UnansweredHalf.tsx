import type { PropsWithChildren } from 'react';

import { HistoryIconButton } from './HistoryIconButton.js';

/**
 * The half with no answer in it yet, under a band as tall as the strip of an answer: what stands
 * in its corner does not move when the answer comes.
 */
export function UnansweredHalf({ children }: PropsWithChildren) {
    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="unanswered-half">
            <div className="flex h-header shrink-0 items-center justify-end px-pad-panel">
                <HistoryIconButton />
            </div>
            <div className="min-h-0 flex-1">{children}</div>
        </div>
    );
}
