import { AddressField, EnvironmentSelect } from '@mandor/env';
import { ConnectIcon, DisconnectIcon, type IconComponent } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { WsState } from '@mandor/ipc';
import type { ConnectionTransport, Environment, Variable } from '@mandor/schema';
import { AddressBar, AddressEnd, Badge, Button } from '@mandor/ui';

import { useElapsedSince } from '../../hooks/useElapsedSince.js';
import type { DialedElsewhere } from '../../lib/dialed-target.js';
import { dotStateFor, type DotState } from '../../lib/dot-state.js';
import { formatElapsed } from '../../lib/format-elapsed.js';
import { ConnectedElsewherePill, ReconnectButton } from './ConnectedElsewhere.js';
import { TransportSelect } from './TransportSelect.js';

type ConnectionToolbarProps = {
    /**
     * What the socket was dialed with, when the document says something else now, and which part
     * differs. Templates as written, never the values they resolve to: they may hold a secret.
     */
    dialedElsewhere?: DialedElsewhere | undefined;
    /** The environment the URL resolves its variables against. */
    environment: Environment | undefined;
    /** The environment the connection chose, which may be one the workspace no longer holds. */
    environmentId: string | null;
    /** The environments the workspace holds: the ones the connection may choose among. */
    environments: readonly Environment[];
    onEnvironmentChange: (environmentId: string | null) => void;
    onReconnect: () => void;
    onToggle: () => void;
    onTransportChange: (transport: ConnectionTransport) => void;
    onUrlChange: (url: string) => void;
    onUrlLeave: () => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
    /** When the socket opened; nothing while it is not open. */
    openedAt: number | undefined;
    transport: ConnectionTransport;
    url: string;
    wsState: WsState;
    /** The namespace a Socket.IO connection joins; the root one is not worth a chip. */
    namespace?: string | undefined;
};

type Toggle = {
    Glyph: IconComponent;
    label: 'cancelConnect' | 'connect' | 'disconnect';
    /** The socket is closing: the one press that is left would only repeat the last one. */
    pending: boolean;
    variant: 'primary' | 'secondary';
};

const CONNECT: Toggle = {
    Glyph: ConnectIcon,
    label: 'connect',
    pending: false,
    variant: 'primary',
};
const DISCONNECT: Toggle = {
    Glyph: DisconnectIcon,
    label: 'disconnect',
    pending: false,
    variant: 'secondary',
};
/** A dial, or the wait for the next one, is closed with the same press that closes an open socket. */
const CANCEL: Toggle = {
    Glyph: DisconnectIcon,
    label: 'cancelConnect',
    pending: false,
    variant: 'secondary',
};

/** What the toggle says and does in each state: only a socket that is closing cannot be pressed. */
const TOGGLE_OF_STATE: Record<WsState, Toggle> = {
    closed: CONNECT,
    closing: { ...CONNECT, pending: true },
    connecting: CANCEL,
    error: CONNECT,
    idle: CONNECT,
    open: DISCONNECT,
    reconnecting: CANCEL,
};

/**
 * Address bar of the connection: the transport it speaks, the environment it resolves against,
 * the namespace it joins and the URL it dials, fused the way an address bar is, closed from
 * inside by the state of the socket and the time it has been connected; then the toggle. The
 * recording heads the activity it records.
 */
export function ConnectionToolbar({
    dialedElsewhere,
    environment,
    environmentId,
    environments,
    onEnvironmentChange,
    onReconnect,
    onToggle,
    onTransportChange,
    onUrlChange,
    onUrlLeave,
    onVariablesChange,
    openedAt,
    transport,
    url,
    wsState,
    namespace,
}: ConnectionToolbarProps) {
    const messages = useMessages('connections');
    const { Glyph, label, pending, variant } = TOGGLE_OF_STATE[wsState];

    return (
        <div
            className="flex h-toolbar shrink-0 items-center gap-gap-control pe-2.5 ps-pad-panel"
            data-part="connection-toolbar"
        >
            <AddressBar className="flex-1">
                <TransportSelect onChange={onTransportChange} value={transport} />
                <EnvironmentSelect
                    onChange={onEnvironmentChange}
                    options={environments}
                    value={environmentId}
                />
                <ConnectionNamespace namespace={namespace} />
                <AddressField
                    environment={environment}
                    label={messages('urlLabel')}
                    onChange={onUrlChange}
                    onLeave={onUrlLeave}
                    onVariablesChange={onVariablesChange}
                    value={url}
                />
                <AddressEnd>
                    <ConnectionStatePill
                        dialedElsewhere={dialedElsewhere}
                        openedAt={openedAt}
                        wsState={wsState}
                    />
                    <ReconnectButton dialedElsewhere={dialedElsewhere} onReconnect={onReconnect} />
                </AddressEnd>
            </AddressBar>
            <Button loading={pending} onClick={onToggle} size="lg" variant={variant}>
                <Glyph size="sm" />
                {messages(label)}
            </Button>
        </div>
    );
}

function ConnectionNamespace({ namespace }: Pick<ConnectionToolbarProps, 'namespace'>) {
    if (namespace === undefined || namespace === '/') {
        return null;
    }

    return (
        <span
            className="shrink-0 px-pad-control font-ui text-sm text-text-secondary"
            data-part="connection-namespace"
        >
            {namespace}
        </span>
    );
}

/** The face of the pill for each state of the socket worth one; the others draw none. */
const PILL_BY_DOT_STATE: Partial<
    Record<DotState, { label: 'stateConnected' | 'stateConnecting'; tone: 'success' | 'warning' }>
> = {
    connected: { label: 'stateConnected', tone: 'success' },
    connecting: { label: 'stateConnecting', tone: 'warning' },
};

/**
 * The state of the socket inside the end of the address, and how long it has been connected. A
 * closed connection shows nothing there: the toggle beside already says it can connect.
 */
function ConnectionStatePill({
    dialedElsewhere,
    openedAt,
    wsState,
}: Pick<ConnectionToolbarProps, 'dialedElsewhere' | 'openedAt' | 'wsState'>) {
    const messages = useMessages('connections');
    const elapsed = useElapsedSince(openedAt);
    const pill = PILL_BY_DOT_STATE[dotStateFor(wsState)];

    if (pill === undefined) {
        return null;
    }

    if (dialedElsewhere !== undefined && wsState === 'open') {
        return <ConnectedElsewherePill dialedElsewhere={dialedElsewhere} />;
    }

    const said =
        openedAt === undefined
            ? messages(pill.label)
            : messages('stateSince', {
                  elapsed: formatElapsed(elapsed),
                  state: messages(pill.label),
              });

    return (
        <Badge className="h-5 gap-gap-icon-text px-1.5 font-semibold tabular-nums" tone={pill.tone}>
            <span aria-hidden className="size-1.5 rounded-full bg-current" />
            <span data-part="connection-state">{said}</span>
        </Badge>
    );
}
