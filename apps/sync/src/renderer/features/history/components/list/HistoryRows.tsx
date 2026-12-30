import { useLanguage, useMessages } from '@mandor/i18n';
import { EmptyState, RowList, useRowWindow } from '@mandor/ui';
import { useMemo, useRef } from 'react';
import { useStore } from 'zustand';

import { historyStore } from '../../history-store.js';
import { useHistoryNarrowing } from '../../hooks/useHistoryNarrowing.js';
import { sendsMatching } from '../../lib/history-filter.js';
import { historyTimeline, type HistoryLine } from '../../lib/history-timeline.js';
import { selectHistoryFor } from '../../select-history-for.js';
import { HistoryDayRow } from '../row/HistoryDayRow.js';
import { HistoryRow } from '../row/HistoryRow.js';

type HistoryRowsProps = {
    workspaceId: string;
};

/** The sends the filter keeps, by days. Only the lines in view are in the DOM. */
export function HistoryRows({ workspaceId }: HistoryRowsProps) {
    const labels = useMessages('history');
    const language = useLanguage();
    const scroller = useRef<HTMLDivElement>(null);
    const { older, query, show, summaries } = useStore(historyStore, selectHistoryFor(workspaceId));
    const { words } = useHistoryNarrowing(workspaceId);
    const lines = useMemo(
        () =>
            historyTimeline(
                summaries.filter(sendsMatching({ query, show }, words)),
                new Date(),
                language,
            ),
        [language, query, show, summaries, words],
    );
    const view = useRowWindow({
        count: lines.length,
        keyOf: (index) => lines[index]?.key ?? index,
        scroller: () => scroller.current,
    });

    return (
        <div
            className="min-h-0 flex-1 overflow-y-auto"
            data-part="history-rows-scroller"
            ref={scroller}
        >
            {/* While older parts are on their way, one of them may still match. */}
            <NoMatch shown={summaries.length > 0 && lines.length === 0 && older === null} />
            <div data-part="history-rows-viewport" data-total-size={`${String(view.total)}px`}>
                <RowList
                    count={lines.length}
                    data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                    data-part="history-rows-window"
                    label={labels('list')}
                    scrollTo={view.scrollTo}
                >
                    {view.drawn.map(({ index, key }) => (
                        <HistoryTimelineLine
                            key={key}
                            line={lines[index]}
                            workspaceId={workspaceId}
                        />
                    ))}
                </RowList>
            </div>
        </div>
    );
}

function NoMatch({ shown }: { shown: boolean }) {
    const labels = useMessages('history');

    if (!shown) {
        return null;
    }

    return (
        <EmptyState description={labels('noMatch')} icon="search" title={labels('noMatchTitle')} />
    );
}

type HistoryTimelineLineProps = { line: HistoryLine | undefined; workspaceId: string };

function HistoryTimelineLine({ line, workspaceId }: HistoryTimelineLineProps) {
    if (line === undefined) {
        return null;
    }

    if (line.kind === 'day') {
        return <HistoryDayRow day={line.day} near={line.near} />;
    }

    return <HistoryRow summary={line.summary} workspaceId={workspaceId} />;
}
