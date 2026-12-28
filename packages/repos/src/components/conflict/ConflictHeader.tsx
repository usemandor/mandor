import type { ConflictDetail } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';
import { Badge, Button } from '@mandor/ui';
import { useStore } from 'zustand';

import { useResolveConflict } from '../../hooks/useResolveConflict.js';
import { clashesOf, missingIn } from '../../lib/clashes.js';
import { conflictsPageStore } from '../../lib/conflicts-page-store.js';
import { standingPicks } from '../../lib/standing-picks.js';
import { ConflictAuthorFact } from './ConflictAuthorFact.js';

type ConflictHeaderProps = {
    detail: ConflictDetail | undefined;
    name: string;
    waiting: boolean;
};

/** The name of the file, who made each side, and the ways to answer it whole. */
export function ConflictHeader({ detail, name, waiting }: ConflictHeaderProps) {
    return (
        <header
            className="flex min-w-0 flex-wrap items-center gap-gap-control p-pad-panel"
            data-part="conflict-header"
        >
            <div className="flex min-w-0 flex-1 basis-60 flex-col gap-gap-tight">
                <h1 className="truncate text-md font-semibold text-text-primary">{name}</h1>
                <div className="flex min-w-0 flex-wrap items-center gap-x-gap-group text-xs text-text-secondary">
                    <ConflictAuthorFact author={detail?.ours} side="ours" />
                    <ConflictAuthorFact author={detail?.theirs} side="theirs" />
                </div>
            </div>
            <ConflictAnswer detail={detail} waiting={waiting} />
        </header>
    );
}

type ConflictAnswerProps = { detail: ConflictDetail | undefined; waiting: boolean };

/** Take one side for the whole file, or write what was picked. */
function ConflictAnswer({ detail, waiting }: ConflictAnswerProps) {
    const messages = useMessages('conflicts');
    const resolve = useResolveConflict();
    const picks = useStore(conflictsPageStore, (state) => state.picks[detail?.id ?? '']);

    if (!waiting) {
        return <Badge tone="success">{messages('doneBadge')}</Badge>;
    }

    if (detail === undefined) {
        return null;
    }

    const missing = missingIn(detail, standingPicks(detail, picks).picks);
    const units = clashesOf(detail).flatMap((clash) => clash.units);
    const author = detail.theirs?.author;

    return (
        <div className="flex shrink-0 flex-wrap items-center gap-gap-control">
            <Button
                onClick={() => {
                    conflictsPageStore.getState().choose(detail.id, units, 'ours');
                }}
            >
                {messages('allMine')}
            </Button>
            <Button
                onClick={() => {
                    conflictsPageStore.getState().choose(detail.id, units, 'theirs');
                }}
            >
                {author === undefined
                    ? messages('allTheirsUnnamed')
                    : messages('allTheirs', { name: author })}
            </Button>
            <Button
                disabled={missing > 0}
                disabledReason={messages('missing', { count: missing })}
                onClick={() => {
                    resolve(detail.id);
                }}
                variant="primary"
            >
                {messages('resolve')}
            </Button>
        </div>
    );
}
