import { useMessages } from '@mandor/i18n';
import { CARD_LINE_HEIGHT } from '@mandor/ui';
import { useStore } from 'zustand';

import { CardList } from '../../../card/components/card/CardList.js';
import { reachFrom } from '../../../card/lib/reach-from.js';
import { importRowsStore } from '../../../import/import-rows-store.js';
import type { QueueStage, QueueView } from '../../lib/queue-view.js';
import { queueStore } from '../../queue-store.js';
import { QueueRow } from './QueueRow.js';

/** What a row adds to its height to say under its name why it was left out. */
const REASON_HEIGHT = 20;

/** How tall a row counts before it is drawn: most of a list are lines, all of what was left out has its reason. */
const ROW_HEIGHTS: Readonly<Record<QueueStage, number>> = {
    broken: CARD_LINE_HEIGHT + REASON_HEIGHT,
    finished: CARD_LINE_HEIGHT,
    idle: CARD_LINE_HEIGHT,
    working: CARD_LINE_HEIGHT,
};

type QueueListProps = {
    view: QueueView;
};

/**
 * The documents of the queue. The tabulator stops in it once, at the row the keyboard was left
 * on.
 */
export function QueueList({ view: { ids, stage, stops } }: QueueListProps) {
    const messages = useMessages('import');
    const left = useStore(queueStore, (state) => state.line);
    const running = useStore(importRowsStore, (state) =>
        ids.findIndex((id) => state.byId[id]?.state === 'running'),
    );
    const stop = stops.find((id) => id === left) ?? stops[0];

    return (
        <CardList
            ids={ids}
            kept={reachFrom(stops, stop)}
            label={messages('queue.list')}
            rowHeight={ROW_HEIGHTS[stage]}
            running={running}
        >
            {ids.map((id) => (
                <QueueRow id={id} key={id} stop={id === stop} />
            ))}
        </CardList>
    );
}
