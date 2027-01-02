import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { Breadcrumbs, cn, IconButton, type BreadcrumbsField } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { TransportLogo } from '../transport/TransportLogo.js';

type ConnectionCrumbsProps = PropsWithChildren<{
    /** How a reader names letting go of what the band names: an event, or an operation. */
    closeLabel: string;
    onClose: () => void;
    /** The event the connection emits to, written in the last stretch when it can be. */
    field?: BreadcrumbsField | undefined;
    /** Where the event being composed is filed, outermost first. */
    parts: readonly string[];
    /** What the connection dials: its logo heads the trail, as the protocol heads a request's. */
    transport: ConnectionTransport;
}>;

/**
 * The band naming what the connection holds, an event or an operation, and the one way to let it
 * go. What is written inside sits between the trail and that way out: the send of what it names.
 *
 * It heads the half of the event, not the whole panel: the activity beside it belongs to the
 * connection and goes on whatever event is open. Its height is the one of the activity head, so
 * the two halves start on one line.
 */
export function ConnectionCrumbs({
    children,
    closeLabel,
    field,
    onClose,
    parts,
    transport,
}: ConnectionCrumbsProps) {
    const messages = useMessages('connections');
    const unnamed = parts.length === 0 && field === undefined;

    return (
        <div
            className="flex h-header shrink-0 items-center gap-gap-control px-pad-panel"
            data-part="connection-crumbs"
        >
            <div className="flex min-w-0 flex-auto items-center gap-gap-control">
                {/*
                 * Sized by what it names, so a pick beside it shares the band instead of yielding;
                 * one that names nothing is its logo alone, and the pick reads right after it.
                 */}
                <div
                    className={cn('flex min-w-0 items-center', unnamed ? 'flex-none' : 'flex-auto')}
                >
                    <Breadcrumbs field={field} label={messages('breadcrumbs')} parts={parts}>
                        <TransportLogo transport={transport} />
                    </Breadcrumbs>
                </div>
                {children}
            </div>
            <IconButton icon="close" label={closeLabel} onClick={onClose} />
        </div>
    );
}
