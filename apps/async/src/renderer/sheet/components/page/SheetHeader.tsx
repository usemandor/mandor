import { useItem } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import type { PropsWithChildren } from 'react';

import type { ComposedKind } from '../../../composer/composed-kind.js';
import { TransportLogo } from '../../../features/connections/components/transport/TransportLogo.js';
import { TRANSPORT_LABELS } from '../../../features/connections/lib/transport-labels.js';
import { MessageMark } from '../../../features/messages/components/mark/MessageMark.js';
import { useCollectionName } from '../../hooks/useCollectionName.js';
import { SHEET_KINDS } from '../../sheet-kinds.js';
import { SheetOrigin } from './SheetOrigin.js';

/** Its children are the name of the item. */
type SheetHeaderProps = PropsWithChildren<{
    /** Where a message goes, said whole; empty when it names nothing of its own. */
    detail?: string | undefined;
    kind: ComposedKind;
}>;

/**
 * The mark of the transport the item is written for, or of what comes in, and beside it what the
 * item is.
 */
export function SheetHeader({ children, detail, kind }: SheetHeaderProps) {
    const sheet = useMessages('sheet');
    const connections = useMessages('connections');
    const { resource } = useItem();
    const collection = useCollectionName(resource);
    const { transport, typeName } = SHEET_KINDS[kind];

    return (
        <header
            className="flex min-w-0 shrink-0 items-center gap-gap-group"
            data-part="sheet-header"
        >
            <MessageMark transport={transport}>
                <TransportLogo transport={transport} />
            </MessageMark>
            <div className="flex min-w-0 flex-1 flex-col gap-gap-tight" data-part="sheet-names">
                {children}
                <SheetOrigin
                    collection={collection}
                    detail={detail}
                    typeName={sheet(typeName, {
                        transport: connections(TRANSPORT_LABELS[transport]),
                    })}
                />
            </div>
        </header>
    );
}
