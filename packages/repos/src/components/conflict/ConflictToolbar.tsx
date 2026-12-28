import type { ConflictDetail } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';
import { useStore } from 'zustand';

import { missingIn } from '../../lib/clashes.js';
import { conflictsPageStore } from '../../lib/conflicts-page-store.js';
import { standingPicks } from '../../lib/standing-picks.js';
import { ViewOption } from '../view/ViewOption.js';
import { ViewSwitch } from '../view/ViewSwitch.js';

type ConflictToolbarProps = { detail: ConflictDetail; waiting: boolean };

/** How much is left to pick, and the two ways of looking at the file. */
export function ConflictToolbar({ detail, waiting }: ConflictToolbarProps) {
    const messages = useMessages('conflicts');
    const resultView = useStore(conflictsPageStore, (state) => state.resultView);
    const picks = useStore(conflictsPageStore, (state) => state.picks[detail.id]);
    const missing = missingIn(detail, standingPicks(detail, picks).picks);
    const count = missing === 0 ? messages('allChosen') : messages('unchosen', { count: missing });

    return (
        <div
            className="flex shrink-0 items-center justify-between gap-gap-control border-b border-border-subtle px-pad-panel py-1"
            data-part="conflict-toolbar"
        >
            <span className="min-w-0 truncate text-xs text-text-secondary">
                {waiting ? count : messages('doneBadge')}
            </span>
            <ViewSwitch label={messages('viewLabel')}>
                <ViewButton pressed={!resultView} view={false} />
                <ViewButton pressed={resultView} view />
            </ViewSwitch>
        </div>
    );
}

/** `view` says whether the button is the one of the result. */
function ViewButton({ pressed, view }: { pressed: boolean; view: boolean }) {
    const messages = useMessages('conflicts');

    return (
        <ViewOption
            onPress={() => {
                conflictsPageStore.getState().setResultView(view);
            }}
            pressed={pressed}
        >
            {messages(view ? 'viewResult' : 'viewClashes')}
        </ViewOption>
    );
}
