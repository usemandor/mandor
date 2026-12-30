import { useMessages } from '@mandor/i18n';
import { Card, EmptyAction, EmptyActions, EmptyState } from '@mandor/ui';
import { useLayoutEffect } from 'react';
import { useStore } from 'zustand';

import { useChangeList, type ChangeListing } from '../../hooks/useChangeList.js';
import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { isBareHistory } from '../../lib/bare-history.js';
import { changesPageStore } from '../../lib/changes-page-store.js';
import { ChangeHistory } from './ChangeHistory.js';
import { ChangeOrigin } from './ChangeOrigin.js';
import { ChangeSkeleton } from './ChangeSkeleton.js';
import { ChangeView } from './ChangeView.js';

/** The history of an origin: the timeline on the left, the change looked at beside it. */
export function ChangesPage() {
    const messages = useMessages('changes');
    const origin = useViewedOrigin();
    const list = useChangeList(origin.id);
    const all = useStore(changesPageStore, (state) => state.show === 'all' && state.query === '');
    const chosen = useStore(changesPageStore, (state) =>
        state.origin === origin.id ? state.selected : null,
    );
    const selected = chosen ?? list.rows[0]?.id ?? null;

    useLayoutEffect(() => {
        changesPageStore.getState().see(origin.id);
    }, [origin.id]);

    if (list.status === 'failed') {
        return (
            <Card>
                <ChangeOrigin />
                <EmptyState
                    description={messages('readFailedHint')}
                    icon="warning"
                    title={messages('readFailed')}
                >
                    <EmptyActions>
                        <EmptyAction icon="refresh" onClick={list.retry}>
                            {messages('retry')}
                        </EmptyAction>
                    </EmptyActions>
                </EmptyState>
            </Card>
        );
    }

    return <HistoryPage bare={all && isBareHistory(list)} list={list} selected={selected} />;
}

type HistoryPageProps = { list: ChangeListing; selected: string | null; bare: boolean };

function HistoryPage({ list, selected, bare }: HistoryPageProps) {
    const messages = useMessages('changes');

    if (bare) {
        return (
            <Card>
                <ChangeOrigin />
                <EmptyState
                    description={messages('emptyHint')}
                    icon="history"
                    title={messages('empty')}
                />
            </Card>
        );
    }

    return (
        <div className="@container flex h-full min-h-0 min-w-0 flex-col" data-part="changes-page">
            <div className="flex min-h-0 flex-1 items-stretch gap-gap-gutter">
                <div
                    className="flex w-66 shrink-0 flex-col @4xl:w-76"
                    data-part="changes-page-history"
                >
                    <ChangeHistory list={list} selected={selected} />
                </div>
                <div
                    className="flex min-h-0 min-w-0 flex-1 flex-col gap-gap-gutter"
                    data-part="changes-page-change"
                >
                    <ShownChange list={list} selected={selected} />
                </div>
            </div>
        </div>
    );
}

type ShownChangeProps = { list: ChangeListing; selected: string | null };

function ShownChange({ list, selected }: ShownChangeProps) {
    const messages = useMessages('changes');

    if (selected !== null) {
        return <ChangeView change={selected} />;
    }

    if (list.status === 'reading') {
        return <ChangeSkeleton />;
    }

    return (
        <Card>
            <EmptyState
                description={messages('noMatchHint')}
                icon="history"
                title={messages('noMatch')}
            />
        </Card>
    );
}
