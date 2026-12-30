import type { HistoryEntry } from '@mandor/schema';

import { HistorySendHeader } from './HistorySendHeader.js';
import { HistorySides } from './HistorySides.js';

type HistoryEntryViewProps = {
    entry: HistoryEntry;
    resource: string;
};

/**
 * One send in full, read only: what it was, and under it the request as it left beside what
 * came back. The panel of a live request is not touched: the views it reads bodies, headers and
 * cookies with are composed here.
 */
export function HistoryEntryView({ entry, resource }: HistoryEntryViewProps) {
    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-col gap-gap-gutter"
            data-part="history-entry"
        >
            <HistorySendHeader entry={entry} />
            <div className="min-h-0 flex-1">
                <HistorySides entry={entry} resource={`${resource}#${entry.id}`} />
            </div>
        </div>
    );
}
