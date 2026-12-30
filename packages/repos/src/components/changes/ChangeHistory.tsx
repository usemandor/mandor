import { useMessages } from '@mandor/i18n';
import { Card } from '@mandor/ui';

import type { ChangeListing } from '../../hooks/useChangeList.js';
import { ChangeFilter } from './ChangeFilter.js';
import { ChangeOrigin } from './ChangeOrigin.js';
import { ChangePending } from './ChangePending.js';
import { ChangeRows } from './ChangeRows.js';
import { ChangeRowsSkeleton } from './ChangeRowsSkeleton.js';

type ChangeHistoryProps = { list: ChangeListing; selected: string | null };

/** The history of the origin: whose it is, what narrows it, its changes and how much is left to sync. */
export function ChangeHistory({ list, selected }: ChangeHistoryProps) {
    const messages = useMessages('changes');

    return (
        <Card aria-label={messages('listLabel')}>
            <ChangeOrigin />
            <ChangeFilter />
            <HistoryRows list={list} selected={selected} />
            <ChangePending pending={list.pending} />
        </Card>
    );
}

function HistoryRows({ list, selected }: ChangeHistoryProps) {
    if (list.status === 'reading') {
        return <ChangeRowsSkeleton />;
    }

    return <ChangeRows list={list} selected={selected} />;
}
