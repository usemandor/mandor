import { useMemo, type ReactNode } from 'react';

import { pickByKind, type ActivityEntry, type ByEntryKind } from '../../activity-entry.js';
import { RowPointerContext } from '../../row-pointer.js';
import { ConnectionFaultRow } from './ConnectionFaultRow.js';
import { ConnectionMessageRow } from './ConnectionMessageRow.js';
import { ConnectionScriptRow } from './ConnectionScriptRow.js';
import { ConnectionStatusRow } from './ConnectionStatusRow.js';

const ROW_OF_KIND: ByEntryKind<ReactNode> = {
    'connection-message': (entry) => <ConnectionMessageRow entry={entry} />,
    'connection-fault': (entry) => <ConnectionFaultRow entry={entry} />,
    'connection-status': (entry) => <ConnectionStatusRow entry={entry} />,
    'connection-script': (entry) => <ConnectionScriptRow entry={entry} />,
};

type ActivityRowProps = {
    entry: ActivityEntry;
    /** Whether the pointer is over it, which is when its tooltips are worth mounting. */
    pointed?: boolean | undefined;
};

/** The line of the timeline an entry draws, chosen by its kind. */
export function ActivityRow({ entry, pointed = false }: ActivityRowProps) {
    const pointer = useMemo(() => ({ entryId: entry.id, pointed }), [entry.id, pointed]);

    return <RowPointerContext value={pointer}>{pickByKind(ROW_OF_KIND, entry)}</RowPointerContext>;
}
