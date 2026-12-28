import { useMessages } from '@mandor/i18n';
import { Card, EmptyState } from '@mandor/ui';

import { usePageFiles } from '../../hooks/usePageFiles.js';
import { ConflictFile } from './ConflictFile.js';
import { ConflictFileList } from './ConflictFileList.js';

/** Every file that waits for an answer, on the left; the one being answered, beside them. */
export function ConflictsPage() {
    const messages = useMessages('conflicts');
    const { known, waiting, selected } = usePageFiles();

    if (selected === undefined) {
        return (
            <Card>
                <EmptyState
                    description={messages('nothingHint')}
                    icon="check"
                    title={messages('nothing')}
                />
            </Card>
        );
    }

    return (
        <div
            className="flex h-full min-h-0 min-w-0 items-stretch gap-gap-gutter"
            data-part="conflicts-page"
        >
            <div className="flex w-66 shrink-0 flex-col" data-part="conflicts-page-files">
                <ConflictFileList files={known} selectedId={selected.id} waiting={waiting} />
            </div>
            <div
                className="flex min-h-0 min-w-0 flex-1 flex-col gap-gap-gutter"
                data-part="conflicts-page-file"
            >
                <ConflictFile
                    file={selected}
                    key={selected.id}
                    waiting={waiting.has(selected.id)}
                />
            </div>
        </div>
    );
}
