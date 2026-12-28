import type { ConflictSummary } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';
import { originName, useShellStore } from '@mandor/shell';
import { Card, ProgressLine } from '@mandor/ui';

import { ConflictFileEntries } from './ConflictFileEntries.js';

type ConflictFileListProps = {
    files: readonly ConflictSummary[];
    selectedId: string;
    waiting: ReadonlySet<string>;
};

/** How far along the answering is, the files of it and what happens when none is left. */
export function ConflictFileList({ files, selectedId, waiting }: ConflictFileListProps) {
    const messages = useMessages('conflicts');
    const origin = useShellStore(() => originName());
    const left = files.filter((each) => waiting.has(each.id)).length;
    const done = files.length - left;
    const progress = messages('progress', { done, count: files.length });

    return (
        <Card aria-label={messages('listLabel')}>
            <header className="flex shrink-0 flex-col gap-gap-tight p-pad-panel">
                <h2 className="text-sm font-semibold text-text-primary">
                    {left === 0 ? messages('allDone') : messages('filesLeft', { count: left })}
                </h2>
                <p className="text-xs text-text-secondary">{progress}</p>
                <ProgressLine label={progress} tone="success" value={done / files.length} />
            </header>
            <ConflictFileEntries files={files} selectedId={selectedId} waiting={waiting} />
            <p className="shrink-0 border-t border-border-subtle p-pad-panel text-xs text-text-secondary">
                {messages('footer', { name: origin })}
            </p>
        </Card>
    );
}
