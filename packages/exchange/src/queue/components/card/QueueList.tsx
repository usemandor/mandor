import { useMessages } from '@mandor/i18n';
import { CARD_LINE_HEIGHT, useRowWindow, walkWithin } from '@mandor/ui';
import { useRef } from 'react';
import { useStore } from 'zustand';

import { useQueueFollow } from '../../hooks/useQueueFollow.js';
import type { QueueStage, QueueView } from '../../lib/queue-view.js';
import { reachFrom } from '../../lib/reach-from.js';
import { queueStore } from '../../queue-store.js';
import { QueueRow } from './QueueRow.js';

/** Up and down walk what can be pressed in the card: the rows that lead somewhere and retry. */
const walkQueue = walkWithin('button');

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
 * The documents of the queue, only the ones on screen in the DOM: a thousand cost what ten do. The
 * tabulator stops in it once, at the row the keyboard was left on.
 */
export function QueueList({ view: { ids, stage, stops } }: QueueListProps) {
    const messages = useMessages('import');
    const list = useRef<HTMLUListElement>(null);
    const left = useStore(queueStore, (state) => state.line);
    const stop = stops.find((id) => id === left) ?? stops[0];
    const rows = useRowWindow({
        count: ids.length,
        kept: reachFrom(stops, stop).map((id) => ids.indexOf(id)),
        keyOf: (index) => ids[index] ?? index,
        rowHeight: ROW_HEIGHTS[stage],
        scroller: () => list.current,
    });
    const letGo = useQueueFollow(ids, rows.scrollTo);

    return (
        <ul
            aria-label={messages('queue.list')}
            className="relative m-1.5 max-h-64 overflow-y-auto"
            data-part="queue-list"
            data-total-size={`${String(rows.total)}px`}
            onKeyDown={(event) => {
                letGo();
                walkQueue(event);
            }}
            onPointerDown={letGo}
            onWheel={letGo}
            ref={list}
        >
            {rows.drawn.map(({ index, key, start }) => (
                <QueueRow
                    count={ids.length}
                    id={key}
                    index={index}
                    key={key}
                    measure={rows.measure}
                    start={start}
                    stop={key === stop}
                />
            ))}
        </ul>
    );
}
