import { useMessages } from '@mandor/i18n';
import { useRowWindow } from '@mandor/ui';
import { useRef } from 'react';

import { sectionTitle } from '../../lib/section-title.js';
import type { DiffEntry } from '../../lib/diff-entries.js';
import { ChangeDiffLine } from './ChangeDiffLine.js';

/** How tall a line of one row of text stands before it is measured. */
const LINE_HEIGHT = 22;

type ChangeDiffLinesProps = { entries: readonly DiffEntry[]; numbered: boolean };

/** The difference line by line. Only the lines in view are drawn. */
export function ChangeDiffLines({ entries, numbered }: ChangeDiffLinesProps) {
    const messages = useMessages('changes');
    const scroller = useRef<HTMLDivElement>(null);
    const view = useRowWindow({
        count: entries.length,
        keyOf: (index) => entries[index]?.key ?? index,
        rowHeight: LINE_HEIGHT,
        scroller: () => scroller.current,
    });

    return (
        <div
            className="min-h-0 flex-1 overflow-y-auto py-1"
            data-part="change-lines-scroller"
            ref={scroller}
        >
            <div data-part="change-lines-viewport" data-total-size={`${String(view.total)}px`}>
                <ul
                    aria-label={messages('diffLabel')}
                    data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                    data-part="change-lines-window"
                >
                    {view.drawn.map(({ index, key }) => (
                        <li
                            data-index={index}
                            data-part="change-diff-line"
                            key={key}
                            ref={view.measure}
                        >
                            <DiffEntryLine entry={entries[index]} numbered={numbered} />
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

type DiffEntryLineProps = { entry: DiffEntry | undefined; numbered: boolean };

function DiffEntryLine({ entry, numbered }: DiffEntryLineProps) {
    if (entry === undefined) {
        return null;
    }

    if (entry.kind === 'part') {
        return <PartName name={entry.name} />;
    }

    return <ChangeDiffLine numbered={numbered} row={entry.row} />;
}

function PartName({ name }: { name: string }) {
    const messages = useMessages('conflicts');

    return (
        <h3 className="px-pad-panel pt-pad-control pb-1 text-xs font-semibold text-text-secondary">
            {sectionTitle(messages, name)}
        </h3>
    );
}
