import { useMessages } from '@mandor/i18n';
import { Button, cn, StatusDot, Tooltip } from '@mandor/ui';

import type { ComposedKind } from '../../../composer/composed-kind.js';
import { TransportLogo } from '../../../features/connections/components/transport/TransportLogo.js';
import type { OutboundTarget } from '../../../outbound/outbound-port.js';
import { useSheetActions } from '../../hooks/useSheetActions.js';

type SheetConnectionRowProps = {
    kind: ComposedKind;
    name: string;
    /** The one that would be taken: the only filled button of the sheet. */
    primary: boolean;
    target: OutboundTarget;
};

/** One connection the item can go to: what it is, where it dials, how it is and the way in. */
export function SheetConnectionRow({ kind, name, primary, target }: SheetConnectionRowProps) {
    const sheet = useMessages('sheet');
    const { open } = useSheetActions(kind, name);

    return (
        // band-policy: list-row — two lines tall; `sheet.css` gives every row its inset.
        <li
            className="flex h-row-pair shrink-0 items-center gap-gap-control"
            data-part="sheet-target"
        >
            <TransportLogo transport={target.transport} />
            {/* Two connections may share a long name: the address that tells them apart keeps room. */}
            <Tooltip content={target.name} whenCut>
                <span className="max-w-2/5 min-w-0 truncate text-sm font-medium text-text-primary">
                    {target.name}
                </span>
            </Tooltip>
            <Tooltip content={target.url} whenCut>
                <span
                    className="min-w-0 flex-1 truncate text-sm text-text-secondary"
                    data-part="sheet-address"
                >
                    {target.url}
                </span>
            </Tooltip>
            <State live={target.live} />
            <Button
                aria-label={sheet('openHereNamed', { name: target.name })}
                onClick={() => {
                    open(target.id);
                }}
                variant={primary ? 'primary' : 'secondary'}
            >
                {sheet('openHere')}
            </Button>
        </li>
    );
}

const STATES = {
    live: { dot: 'connected', label: 'stateConnected', tone: 'text-text-success' },
    shut: { dot: 'disconnected', label: 'stateDisconnected', tone: 'text-text-secondary' },
} as const;

/** The state in words, with the dot of the window beside it for whoever looks. */
function State({ live }: { live: boolean }) {
    const connections = useMessages('connections');
    const state = STATES[live ? 'live' : 'shut'];
    const label = connections(state.label);

    return (
        <span
            className={cn(
                'ms-auto flex shrink-0 items-center gap-gap-icon-text text-xs',
                state.tone,
            )}
            data-part="sheet-state"
        >
            <span aria-hidden="true" className="flex items-center">
                <StatusDot label={label} state={state.dot} />
            </span>
            {label}
        </span>
    );
}
