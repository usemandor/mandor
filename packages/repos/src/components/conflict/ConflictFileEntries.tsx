import type { ConflictSummary } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';
import { RowList, useRowWindow } from '@mandor/ui';
import { useMemo, useRef } from 'react';

import { fileEntries, type FileEntry } from '../../lib/file-entries.js';
import { ConflictFileRow } from './ConflictFileRow.js';
import { ConflictGroupRow } from './ConflictGroupRow.js';

type ConflictFileEntriesProps = {
    files: readonly ConflictSummary[];
    selectedId: string;
    waiting: ReadonlySet<string>;
};

/** The files by the place each sits in. Only the lines in view are drawn. */
export function ConflictFileEntries({ files, selectedId, waiting }: ConflictFileEntriesProps) {
    const messages = useMessages('conflicts');
    const scroller = useRef<HTMLDivElement>(null);
    const entries = useMemo(() => fileEntries(files), [files]);
    const view = useRowWindow({
        count: entries.length,
        keyOf: (index) => entries[index]?.key ?? index,
        scroller: () => scroller.current,
    });

    return (
        <div
            className="min-h-0 flex-1 overflow-y-auto"
            data-part="conflict-files-scroller"
            ref={scroller}
        >
            <div data-part="conflict-files-viewport" data-total-size={`${String(view.total)}px`}>
                <RowList
                    count={entries.length}
                    data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                    data-part="conflict-files-window"
                    label={messages('listLabel')}
                    scrollTo={view.scrollTo}
                >
                    {view.drawn.map(({ index, key }) => (
                        <ConflictEntry
                            entry={entries[index]}
                            key={key}
                            selected={key === selectedId}
                            waiting={waiting.has(key)}
                        />
                    ))}
                </RowList>
            </div>
        </div>
    );
}

type ConflictEntryProps = {
    entry: FileEntry | undefined;
    selected: boolean;
    waiting: boolean;
};

function ConflictEntry({ entry, selected, waiting }: ConflictEntryProps) {
    if (entry === undefined) {
        return null;
    }

    if (entry.kind === 'group') {
        return (
            <ConflictGroupRow
                area={entry.area}
                collection={entry.collection}
                workspace={entry.workspace}
            />
        );
    }

    return <ConflictFileRow file={entry.file} selected={selected} waiting={waiting} />;
}
