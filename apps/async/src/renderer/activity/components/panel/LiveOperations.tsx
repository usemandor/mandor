import { useLanguage, useMessages } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { IconButton } from '@mandor/ui';
import { useStore } from 'zustand';

import {
    liveOperationsStore,
    NO_LIVE_OPERATIONS,
} from '../../../operation-composer/live-operations-store.js';
import { stopOperation } from '../../../operation-composer/stop-operation.js';
import { formatActivityTime } from '../../lib/format-activity-time.js';

type LiveOperationsProps = {
    /** The connection whose operations stand here; none for a timeline that belongs to no connection. */
    connectionId: string | undefined;
};

/**
 * The operations still alive on a connection, in a line over its timeline, each with the time it
 * started and the way to stop it. Two subscriptions of one name tell apart by that time: an
 * ordinal would change meaning the moment the first one ended. A subscription goes on until
 * somebody says so, and a list that hid it would leave the way out to whoever remembered to look.
 * The line is there only while one runs, in the gray of the rest of the chrome: nothing here is a
 * state to alarm about. With more than the line holds it scrolls: squeezed, a name was one letter
 * and the last buttons to stop were out of reach.
 */
export function LiveOperations({ connectionId }: LiveOperationsProps) {
    const messages = useMessages('connections');
    const language = useLanguage();
    const alive = useStore(
        liveOperationsStore,
        (state) =>
            (connectionId === undefined ? undefined : state.byConnection[connectionId]) ??
            NO_LIVE_OPERATIONS,
    );

    if (connectionId === undefined || alive.length === 0) {
        return null;
    }

    return (
        <ul
            aria-label={messages('liveOperations')}
            className="flex h-section shrink-0 items-center gap-gap-control overflow-x-auto overflow-y-hidden border-b border-border-subtle px-pad-panel text-xs text-text-secondary"
            data-part="live-operations"
        >
            {alive.map(({ call, name, operationId, startedAt }) => {
                const label = name ?? messages('operationAnonymous');
                const time = formatActivityTime(startedAt, language);

                return (
                    <li
                        className="flex shrink-0 items-center gap-gap-tight"
                        data-part="live-operation"
                        key={operationId}
                    >
                        <span className="max-w-64 truncate">{label}</span>
                        <time
                            className="shrink-0 tabular-nums"
                            dateTime={new Date(startedAt).toISOString()}
                        >
                            {time}
                        </time>
                        <WaitingWord waiting={call?.waiting === true} />
                        <IconButton
                            icon="close"
                            label={messages('stopOperation', {
                                name: messages('liveOperationSince', { name: label, time }),
                            })}
                            onClick={() => {
                                fireAndForget(stopOperation(connectionId, operationId));
                            }}
                            size="xs"
                        />
                    </li>
                );
            })}
        </ul>
    );
}

/** A call the server has no stream for yet says so: nothing of it has gone out. */
function WaitingWord({ waiting }: { waiting: boolean }) {
    const messages = useMessages('connections');

    if (!waiting) {
        return null;
    }

    return <span className="shrink-0">{messages('callWaitingShort')}</span>;
}
