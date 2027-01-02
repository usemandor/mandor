import type { ConflictSummary } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';
import { CheckIcon, Icon, type IconName, WarningIcon } from '@mandor/icons';
import { shellStore } from '@mandor/shell';
import { ListRow, MethodMark, RowLabel } from '@mandor/ui';
import { useStore } from 'zustand';

import { missingIn } from '../../lib/clashes.js';
import { conflictsPageStore } from '../../lib/conflicts-page-store.js';
import type { ConflictAreaName } from '../../lib/file-entries.js';
import { standingPicks } from '../../lib/standing-picks.js';

/** What stands for a file with no method: the glyph its kind wears in the sidebar. */
const KINDS: Readonly<Record<ConflictAreaName, IconName>> = {
    collections: 'collection',
    connection: 'connection',
    doc: 'markdown',
    environment: 'environment',
    globals: 'globe',
    model: 'model',
    'graphql-schema': 'graphql',
    'grpc-definition': 'transport-grpc',
    response: 'arrow-inbound',
    origins: 'cloud',
    repo: 'cloud',
    workspace: 'folder',
};

type ConflictFileRowProps = {
    file: ConflictSummary;
    selected: boolean;
    waiting: boolean;
};

/** One file of the list: what it is, its name and how much of it is still to answer. */
export function ConflictFileRow({ file, selected, waiting }: ConflictFileRowProps) {
    const messages = useMessages('conflicts');

    return (
        <ListRow
            onSelect={() => {
                conflictsPageStore.getState().setResultView(false);
                shellStore.getState().showConflict(file.id);
            }}
            selected={selected}
        >
            <ConflictFileMark area={file.entity.area} method={file.method} />
            <RowLabel>{file.name === '' ? messages('unnamedFile') : file.name}</RowLabel>
            <ConflictFileState file={file} waiting={waiting} />
        </ListRow>
    );
}

type ConflictFileMarkProps = { area: ConflictAreaName; method: string | undefined };

function ConflictFileMark({ area, method }: ConflictFileMarkProps) {
    if (method === undefined) {
        return <Icon name={KINDS[area]} size="sm" />;
    }

    return <MethodMark compact method={method} />;
}

/** What is left to answer in a file, or the mark that nothing is. */
function ConflictFileState({ file, waiting }: { file: ConflictSummary; waiting: boolean }) {
    const messages = useMessages('conflicts');
    const open = useStore(conflictsPageStore, (state) => {
        const detail = state.details[file.id];

        return detail === undefined
            ? file.open
            : missingIn(detail, standingPicks(detail, state.picks[file.id]).picks);
    });

    if (!waiting) {
        return (
            <span aria-label={messages('doneBadge')} className="text-text-success" role="img">
                <CheckIcon size="sm" />
            </span>
        );
    }

    // Everything picked and nothing written yet: it still waits, with no number to say.
    const left = open === 0 ? undefined : open;

    return (
        <span
            aria-label={[messages('fileOpen'), left].filter(Boolean).join(': ')}
            className="flex shrink-0 items-center gap-gap-tight text-xs text-text-warning tabular-nums"
            role="img"
        >
            {left}
            <WarningIcon size="sm" />
        </span>
    );
}
