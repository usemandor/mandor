import { useMessages } from '@mandor/i18n';
import type { ChangeDetail, ChangeDiff, ChangeDiffView } from '@mandor/ipc';
import { MIB_BYTES, sizeNameOf } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { Card, EmptyState } from '@mandor/ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { useHeld } from '../../hooks/useHeld.js';
import { useKindWords } from '../../hooks/useKindWords.js';
import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { diffEntries } from '../../lib/diff-entries.js';
import { changesPageStore } from '../../lib/changes-page-store.js';
import { sayDiff } from '../../lib/kind-words.js';
import { ChangeDiffBar } from './ChangeDiffBar.js';
import { ChangeDiffLines } from './ChangeDiffLines.js';

type ChangeDiffCardProps = { change: ChangeDetail; at: number };

/** The difference of one file of the change. Only that one is held. */
export function ChangeDiffCard({ change, at }: ChangeDiffCardProps) {
    const messages = useMessages('changes');
    const origin = useViewedOrigin();
    const view = useStore(changesPageStore, (state) => state.view);
    const file = change.files[at];
    const diff = useHeld(
        file === undefined ? null : `${origin.id}:${change.id}:${String(at)}:${view}`,
        () => bridge.changes.diff({ id: origin.id, change: change.id, file: at, view }),
    );

    if (file === undefined) {
        return null;
    }

    return (
        <Card aria-label={messages('diffLabel')}>
            <ChangeDiffBar at={at} change={change} file={file} />
            <ChangeDiffBody diff={diff} view={view} />
        </Card>
    );
}

type ChangeDiffBodyProps = { diff: ChangeDiff | null | undefined; view: ChangeDiffView };

function ChangeDiffBody({ diff, view }: ChangeDiffBodyProps) {
    const messages = useMessages('changes');
    const words = useKindWords();
    const entries = useMemo(() => diffEntries(sayDiff(diff?.parts ?? [], words)), [diff, words]);

    if (diff === undefined) {
        return <p className="p-pad-panel text-sm text-text-secondary">{messages('reading')}</p>;
    }

    if (diff === null) {
        return (
            <EmptyState
                description={messages('readFailedHint')}
                icon="warning"
                title={messages('readFailed')}
            />
        );
    }

    if (diff.parts === null) {
        return <ChangeDiffWithheld overMb={diff.overMb} />;
    }

    if (entries.length === 0) {
        return <p className="p-pad-panel text-sm text-text-secondary">{messages('noLines')}</p>;
    }

    return <ChangeDiffLines entries={entries} numbered={view === 'text'} />;
}

/** Why nothing of the file is compared: it is too large, or its secrets cannot be told apart. */
function ChangeDiffWithheld({ overMb }: { overMb: number | undefined }) {
    const messages = useMessages('changes');

    if (overMb === undefined) {
        return (
            <EmptyState
                description={messages('hiddenHint')}
                icon="key"
                title={messages('hidden')}
            />
        );
    }

    return (
        <EmptyState
            description={messages('tooLargeHint', { size: sizeNameOf(overMb * MIB_BYTES) })}
            icon="info"
            title={messages('tooLarge')}
        />
    );
}
