import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import { SplitHalf, SplitPane, useRemembered } from '@mandor/ui';

import { HistoryRequestCard } from './HistoryRequestCard.js';
import { HistoryResponseCard } from './HistoryResponseCard.js';

type HistorySidesProps = {
    entry: HistoryEntry;
    resource: string;
};

/** The share of the request, and the narrowest pane that still holds both sides beside. */
const SHARE = 48;
const ROOM = 560;

/** The request and the response of a send, side by side while there is room for both. */
export function HistorySides({ entry, resource }: HistorySidesProps) {
    const labels = useMessages('history');
    const [share, setShare] = useRemembered('history-sides', SHARE);

    return (
        <SplitPane
            className="h-full"
            direction="fit"
            gap="gutter"
            grip
            initial={SHARE}
            label={labels('resizeSides')}
            max={75}
            min={25}
            onValueChange={setShare}
            room={ROOM}
            value={share}
        >
            <SplitHalf>
                <HistoryRequestCard request={entry.request} resource={resource} />
            </SplitHalf>
            <SplitHalf>
                <HistoryResponseCard outcome={entry.outcome} resource={resource} />
            </SplitHalf>
        </SplitPane>
    );
}
