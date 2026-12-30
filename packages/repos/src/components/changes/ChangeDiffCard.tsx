import { useMessages } from '@mandor/i18n';
import { success, type ChangeDetail, type ChangeDiff, type ChangeDiffView } from '@mandor/ipc';
import { MIB_BYTES, sizeNameOf } from '@mandor/schema';
import { bridge } from '@mandor/shell';
import { Card, EmptyState, SkeletonArea } from '@mandor/ui';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { useHeld } from '../../hooks/useHeld.js';
import { useKindWords } from '../../hooks/useKindWords.js';
import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { diffEntries } from '../../lib/diff-entries.js';
import { changesPageStore, diffKey, type ShownDiff } from '../../lib/changes-page-store.js';
import { sayDiff } from '../../lib/kind-words.js';
import { ChangeDiffBar } from './ChangeDiffBar.js';
import { ChangeDiffLines } from './ChangeDiffLines.js';
import { ChangeDiffSkeleton } from './ChangeDiffSkeleton.js';

type ChangeDiffCardProps = { change: ChangeDetail; at: number };

/**
 * The difference of one file of the change. Only one is held, and its bar and its lines are of
 * the same file: the last one stays until the next is read.
 */
export function ChangeDiffCard({ change, at }: ChangeDiffCardProps) {
    const messages = useMessages('changes');
    const origin = useViewedOrigin();
    const view = useStore(changesPageStore, (state) => state.view);
    const file = change.files[at];
    const shown = useHeld('diff', {
        of: origin.id,
        key: file === undefined ? null : diffKey({ change, at, view }),
        ask: async () => {
            const read = await bridge.changes.diff({
                id: origin.id,
                change: change.id,
                file: at,
                view,
            });

            return read.ok ? success({ change, at, view, diff: read.value }) : read;
        },
    });

    if (file === undefined) {
        return null;
    }

    return (
        <Card aria-label={messages('diffLabel')}>
            <ShownBar asked={{ at, change }} shown={shown} />
            <ChangeDiffBody shown={shown} />
        </Card>
    );
}

type ShownBarProps = {
    asked: ChangeDiffCardProps;
    shown: ShownDiff | null | undefined;
};

/** The bar of the difference on screen, or of the one asked for while there is none. */
function ShownBar({ asked, shown }: ShownBarProps) {
    const { change, at } = shown ?? asked;
    const file = change.files[at];

    if (file === undefined) {
        return null;
    }

    return <ChangeDiffBar at={at} change={change} file={file} />;
}

type ChangeDiffBodyProps = { shown: ShownDiff | null | undefined };

function ChangeDiffBody({ shown }: ChangeDiffBodyProps) {
    const messages = useMessages('changes');

    if (shown === undefined) {
        return (
            <SkeletonArea label={messages('reading')}>
                <ChangeDiffSkeleton />
            </SkeletonArea>
        );
    }

    if (shown === null) {
        return (
            <EmptyState
                description={messages('readFailedHint')}
                icon="warning"
                title={messages('readFailed')}
            />
        );
    }

    return <ReadDiff diff={shown.diff} key={diffKey(shown)} view={shown.view} />;
}

type ReadDiffProps = { diff: ChangeDiff; view: ChangeDiffView };

function ReadDiff({ diff, view }: ReadDiffProps) {
    const messages = useMessages('changes');
    const words = useKindWords();
    const entries = useMemo(() => diffEntries(sayDiff(diff.parts ?? [], words)), [diff, words]);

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
