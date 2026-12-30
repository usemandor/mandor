import { useMessages } from '@mandor/i18n';
import { bridge } from '@mandor/shell';
import { Card, EmptyState } from '@mandor/ui';
import { useStore } from 'zustand';

import { useHeld } from '../../hooks/useHeld.js';
import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { changesPageStore } from '../../lib/changes-page-store.js';
import { ChangeBody } from './ChangeBody.js';
import { ChangeBodyDiff } from './ChangeBodyDiff.js';
import { ChangeBodyFiles } from './ChangeBodyFiles.js';
import { ChangeDiffCard } from './ChangeDiffCard.js';
import { ChangeFiles } from './ChangeFiles.js';
import { ChangeHeader } from './ChangeHeader.js';
import { ChangeSkeleton } from './ChangeSkeleton.js';

type ChangeViewProps = { change: string };

/**
 * One change: what it did over its files and the difference of the one on screen. The last one
 * stays drawn while the next is read.
 */
export function ChangeView({ change }: ChangeViewProps) {
    const messages = useMessages('changes');
    const origin = useViewedOrigin();
    const file = useStore(changesPageStore, (state) => state.file);
    const detail = useHeld('change', {
        of: origin.id,
        key: change,
        ask: () => bridge.changes.read({ id: origin.id, change }),
    });

    if (detail === undefined) {
        return <ChangeSkeleton />;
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
            <ChangeBody>
                <ChangeBodyFiles>
                    <ChangeFiles files={detail.files} key={detail.id} selected={at} />
                </ChangeBodyFiles>
                <ChangeBodyDiff>
                    <ChangeDiffCard at={at} change={detail} />
                </ChangeBodyDiff>
            </ChangeBody>
        </>
    );
}
