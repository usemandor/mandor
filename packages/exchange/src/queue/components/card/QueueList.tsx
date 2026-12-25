import { useMessages } from '@mandor/i18n';
import { walkWithin } from '@mandor/ui';
import { useEffect, useRef } from 'react';
import { useStore } from 'zustand';

import { importRowsStore } from '../../../import/import-rows-store.js';
import { QueueRow } from './QueueRow.js';

/** Up and down walk what can be pressed in the card: the rows that lead somewhere and retry. */
const walkQueue = walkWithin('button');

type QueueListProps = {
    ids: readonly string[];
};

/**
 * The documents of the queue. The list goes after the one being written while nobody moves it;
 * whoever scrolls or walks it keeps it where they left it.
 */
export function QueueList({ ids }: QueueListProps) {
    const messages = useMessages('import');
    const list = useRef<HTMLUListElement>(null);
    const freed = useRef(false);
    const running = useStore(
        importRowsStore,
        (state) => state.ids.find((id) => state.byId[id]?.state === 'running') ?? null,
    );

    useEffect(() => {
        if (running !== null && !freed.current) {
            list.current
                ?.querySelector('[data-state="running"]')
                ?.scrollIntoView({ block: 'nearest' });
        }
    }, [running]);

    function free(): void {
        freed.current = true;
    }

    return (
        <ul
            aria-label={messages('queue.list')}
            className="flex max-h-67 flex-col overflow-y-auto p-1.5"
            data-part="queue-list"
            onKeyDown={(event) => {
                free();
                walkQueue(event);
            }}
            onPointerDown={free}
            onWheel={free}
            ref={list}
        >
            {ids.map((id) => (
                <QueueRow id={id} key={id} />
            ))}
        </ul>
    );
}
