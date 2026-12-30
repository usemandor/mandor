import { useMessages } from '@mandor/i18n';
import { EmptyAction, EmptyActions, EmptyArea, EmptyHint } from '@mandor/ui';
import { use } from 'react';

import { FaultActionsContext } from '../../fault-actions.js';

type ActivityEmptyProps = {
    /** How many entries the timeline holds, drawn or not. */
    count: number;
};

/**
 * What stands over a timeline that holds nothing: the way to fill it while the connection is
 * shut, and that nothing came yet while it is open.
 */
export function ActivityEmpty({ count }: ActivityEmptyProps) {
    if (count > 0) {
        return null;
    }

    return (
        <div className="absolute inset-0 flex min-h-0 flex-col" data-part="activity-empty">
            <EmptyArea>
                <EmptyActions>
                    <EmptyLine />
                </EmptyActions>
            </EmptyArea>
        </div>
    );
}

function EmptyLine() {
    const messages = useMessages('connections');
    const connect = use(FaultActionsContext)?.connect;

    if (connect === undefined) {
        return <EmptyHint icon="pulse">{messages('activityNone')}</EmptyHint>;
    }

    return (
        <EmptyAction icon="connect" onClick={connect}>
            {messages('activityConnect')}
        </EmptyAction>
    );
}
