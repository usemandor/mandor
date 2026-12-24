import { useItem } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import { AddIcon } from '@mandor/icons';
import { Button } from '@mandor/ui';
import { useId } from 'react';

import type { ComposedKind } from '../../../composer/composed-kind.js';
import { TRANSPORT_LABELS } from '../../../features/connections/lib/transport-labels.js';
import type { OutboundTarget } from '../../../outbound/outbound-port.js';
import { useServingConnections } from '../../hooks/useServingConnections.js';
import { useSheetActions } from '../../hooks/useSheetActions.js';
import { SHEET_KINDS } from '../../sheet-kinds.js';
import { SheetConnectionRow } from './SheetConnectionRow.js';
import { SheetNoConnection } from './SheetNoConnection.js';

type SheetConnectionsProps = {
    kind: ComposedKind;
    name: string;
};

/** Where the item can go: the connections that send it, or the way to make one. */
export function SheetConnections({ kind, name }: SheetConnectionsProps) {
    const sheet = useMessages('sheet');
    const { resource } = useItem();
    const heading = useId();
    const targets = useServingConnections(kind, resource);

    return (
        <section aria-labelledby={heading} data-part="sheet-connections">
            {/* band-policy: column-line — stands on the edges of the sheet's column, as the rows do. */}
            <div
                className="flex h-control shrink-0 items-center justify-between gap-gap-control"
                data-part="sheet-connections-head"
            >
                <h3 className="truncate text-sm font-semibold text-text-primary" id={heading}>
                    {sheet(SHEET_KINDS[kind].openHeading)}
                </h3>
                <Another count={targets.length} kind={kind} name={name} />
            </div>
            <Offered kind={kind} name={name} targets={targets} />
        </section>
    );
}

/** A connection more, offered beside the heading once there is one to choose. */
function Another({ count, kind, name }: SheetConnectionsProps & { count: number }) {
    const sheet = useMessages('sheet');
    const connections = useMessages('connections');
    const { create } = useSheetActions(kind, name);

    if (count === 0) {
        return null;
    }

    return (
        <Button onClick={create}>
            <AddIcon />
            {sheet('newConnection', {
                transport: connections(TRANSPORT_LABELS[SHEET_KINDS[kind].transport]),
            })}
        </Button>
    );
}

function Offered({ kind, name, targets }: SheetConnectionsProps & { targets: OutboundTarget[] }) {
    const sheet = useMessages('sheet');

    if (targets.length === 0) {
        return <SheetNoConnection kind={kind} name={name} />;
    }

    return (
        <ul aria-label={sheet('connections')} data-part="sheet-targets">
            {targets.map((target, index) => (
                <SheetConnectionRow
                    key={target.id}
                    kind={kind}
                    name={name}
                    primary={index === 0}
                    target={target}
                />
            ))}
        </ul>
    );
}
