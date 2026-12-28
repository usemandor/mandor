import { useLanguage, useMessages } from '@mandor/i18n';
import { RowList, useRowWindow } from '@mandor/ui';
import { useEffect, useEffectEvent, useMemo, useRef } from 'react';

import type { ChangeListing } from '../../hooks/useChangeList.js';
import { timelineOf, type TimelineEntry } from '../../lib/change-days.js';
import { ChangeDayRow } from './ChangeDayRow.js';
import { ChangeRow } from './ChangeRow.js';

/** How tall a change stands before it is measured. */
const CHANGE_HEIGHT = 44;
/** How many rows before the end the next page is asked for. */
const AHEAD = 20;

type ChangeRowsProps = { list: ChangeListing; selected: string | null };

/** The history by days, newest first. Only the lines in view are drawn. */
export function ChangeRows({ list, selected }: ChangeRowsProps) {
    const messages = useMessages('changes');
    const language = useLanguage();
    const scroller = useRef<HTMLDivElement>(null);
    const entries = useMemo(
        () => timelineOf(list.rows, new Date(), language),
        [list.rows, language],
    );
    const view = useRowWindow({
        count: entries.length,
        keyOf: (index) => entries[index]?.key ?? index,
        rowHeight: CHANGE_HEIGHT,
        scroller: () => scroller.current,
    });
    const last = view.drawn.at(-1)?.index ?? 0;
    const reach = useEffectEvent(list.more);

    useEffect(() => {
        if (entries.length > 0 && last >= entries.length - AHEAD) {
            reach();
        }
    }, [entries, last]);

    return (
        <div
            className="min-h-0 flex-1 overflow-y-auto"
            data-part="change-rows-scroller"
            ref={scroller}
        >
            <div data-part="change-rows-viewport" data-total-size={`${String(view.total)}px`}>
                <RowList
                    count={entries.length}
                    data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                    data-part="change-rows-window"
                    label={messages('listLabel')}
                    scrollTo={view.scrollTo}
                >
                    {view.drawn.map(({ index, key }) => (
                        <div
                            data-index={index}
                            data-part="change-line"
                            key={key}
                            ref={view.measure}
                        >
                            <TimelineLine entry={entries[index]} selected={key === selected} />
                        </div>
                    ))}
                </RowList>
            </div>
        </div>
    );
}

type TimelineLineProps = { entry: TimelineEntry | undefined; selected: boolean };

function TimelineLine({ entry, selected }: TimelineLineProps) {
    if (entry === undefined) {
        return null;
    }

    if (entry.kind === 'day') {
        return <ChangeDayRow entry={entry} />;
    }

    return <ChangeRow change={entry.change} selected={selected} />;
}
