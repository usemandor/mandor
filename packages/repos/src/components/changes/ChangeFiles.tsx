import { useMessages } from '@mandor/i18n';
import type { ChangeFile } from '@mandor/ipc';
import { Card, RowList, useRowWindow } from '@mandor/ui';
import { useMemo, useRef } from 'react';

import { changedEntries, type ChangedEntry } from '../../lib/changed-entries.js';
import { ChangedPlaceRow } from './ChangedPlaceRow.js';
import { ChangeFileRow } from './ChangeFileRow.js';

type ChangeFilesProps = { files: readonly ChangeFile[]; selected: number };

/** What the change did, by the place each file sits in. Only the lines in view are drawn. */
export function ChangeFiles({ files, selected }: ChangeFilesProps) {
    const messages = useMessages('changes');
    const scroller = useRef<HTMLDivElement>(null);
    const entries = useMemo(() => changedEntries(files), [files]);
    const view = useRowWindow({
        count: entries.length,
        keyOf: (index) => entries[index]?.key ?? index,
        scroller: () => scroller.current,
    });

    return (
        <Card aria-label={messages('filesLabel')}>
            <div
                className="min-h-0 flex-1 overflow-y-auto py-1"
                data-part="change-files-scroller"
                ref={scroller}
            >
                <div data-part="change-files-viewport" data-total-size={`${String(view.total)}px`}>
                    <RowList
                        count={entries.length}
                        data-offset={`${String(view.drawn[0]?.start ?? 0)}px`}
                        data-part="change-files-window"
                        label={messages('filesLabel')}
                        scrollTo={view.scrollTo}
                    >
                        {view.drawn.map(({ index, key }) => (
                            <ChangedLine entry={entries[index]} key={key} selected={selected} />
                        ))}
                    </RowList>
                </div>
            </div>
        </Card>
    );
}

type ChangedLineProps = { entry: ChangedEntry | undefined; selected: number };

function ChangedLine({ entry, selected }: ChangedLineProps) {
    if (entry === undefined) {
        return null;
    }

    if (entry.kind === 'place') {
        return <ChangedPlaceRow entry={entry} />;
    }

    return <ChangeFileRow at={entry.at} file={entry.file} selected={entry.at === selected} />;
}
