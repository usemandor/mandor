import {
    GraphqlIcon,
    type IconComponent,
    TransportSocketioIcon,
    TransportSseIcon,
    TransportWebsocketIcon,
} from '@mandor/icons';
import type { ConnectionTransport } from '@mandor/schema';

type TransportLogoProps = {
    transport: ConnectionTransport;
};

/**
 * The mark of each transport. Its colour comes from the `data-transport` attribute, resolved by
 * the closed table of brand colours in the stylesheet. The marks of gRPC, MQTT and STOMP are
 * drawn and coloured already: the transport that arrives adds its row here and nothing else.
 */
const LOGOS: Record<ConnectionTransport, IconComponent> = {
    graphql: GraphqlIcon,
    socketio: TransportSocketioIcon,
    sse: TransportSseIcon,
    websocket: TransportWebsocketIcon,
};

/** The mark of a transport, in the colour its brand wears. */
export function TransportLogo({ transport }: TransportLogoProps) {
    const Logo = LOGOS[transport];

    return (
        <span
            aria-hidden="true"
            className="inline-flex size-icon-md shrink-0 items-center justify-center"
            data-part="transport-logo"
            data-transport={transport}
        >
            <Logo className="size-full" />
        </span>
    );
}
