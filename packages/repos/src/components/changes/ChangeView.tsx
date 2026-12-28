import { useMessages } from '@mandor/i18n';
import { bridge } from '@mandor/shell';
import { Card, EmptyState } from '@mandor/ui';
import { useStore } from 'zustand';

import { useHeld } from '../../hooks/useHeld.js';
import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { changesPageStore } from '../../lib/changes-page-store.js';
import { ChangeDiffCard } from './ChangeDiffCard.js';
import { ChangeFiles } from './ChangeFiles.js';
import { ChangeHeader } from './ChangeHeader.js';

type ChangeViewProps = { change: string };

/** One change: what it did over its files and the difference of the one on screen. */
export function ChangeView({ change }: ChangeViewProps) {
    const messages = useMessages('changes');
    const origin = useViewedOrigin();
    const file = useStore(changesPageStore, (state) => state.file);
    const detail = useHeld(`${origin.id}:${change}`, () =>
        bridge.changes.read({ id: origin.id, change }),
    );

    if (detail === undefined) {
        return (
            <Card>
                <p className="p-pad-panel text-sm text-text-secondary">{messages('reading')}</p>
            </Card>
        );
    }

    if (detail === null) {
        return (
            <Card>
                <EmptyState
                    description={messages('readFailedHint')}
                    icon="warning"
                    title={messages('readFailed')}
                />
            </Card>
        );
    }

    const at = file < detail.files.length ? file : 0;

    return (
        <>
            <ChangeHeader change={detail} />
            <div className="@container flex min-h-0 flex-1 flex-col" data-part="change-body">
                <div className="flex min-h-0 flex-1 flex-col gap-gap-gutter @xl:flex-row">
                    <div
                        className="flex h-44 shrink-0 flex-col @xl:h-auto @xl:w-60"
                        data-part="change-body-files"
                    >
                        <ChangeFiles files={detail.files} selected={at} />
                    </div>
                    <div
                        className="flex min-h-0 min-w-0 flex-1 flex-col"
                        data-part="change-body-diff"
                    >
                        <ChangeDiffCard at={at} change={detail} />
                    </div>
                </div>
            </div>
        </>
    );
}
