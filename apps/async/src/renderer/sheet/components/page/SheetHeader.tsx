import { useItem } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';

import type { ComposedKind } from '../../../composer/composed-kind.js';
import { TransportLogo } from '../../../features/connections/components/transport/TransportLogo.js';
import { TRANSPORT_LABELS } from '../../../features/connections/lib/transport-labels.js';
import { useCollectionName } from '../../hooks/useCollectionName.js';
import { SHEET_KINDS } from '../../sheet-kinds.js';
import { SheetName } from './SheetName.js';
import { SheetOrigin } from './SheetOrigin.js';

type SheetHeaderProps = {
    /** The channel a message names. */
    channel?: string | undefined;
    kind: ComposedKind;
    name: string;
};

/** The mark of the transport the item is written for, and beside it what the item is. */
export function SheetHeader({ channel, kind, name }: SheetHeaderProps) {
    const sheet = useMessages('sheet');
    const connections = useMessages('connections');
    const { resource } = useItem();
    const collection = useCollectionName(resource);
    const { transport, typeName } = SHEET_KINDS[kind];

    return (
        <header className="flex shrink-0 items-center gap-gap-group" data-part="sheet-header">
            <TransportLogo transport={transport} />
            <div className="flex min-w-0 flex-1 flex-col gap-gap-tight" data-part="sheet-names">
                <SheetName name={name} />
                <SheetOrigin
                    channel={channel}
                    collection={collection}
                    typeName={sheet(typeName, {
                        transport: connections(TRANSPORT_LABELS[transport]),
                    })}
                />
            </div>
        </header>
    );
}
