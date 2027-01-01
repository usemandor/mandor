import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';

type TransportNoteProps = {
    section: string;
    transport: ConnectionTransport;
};

/** A broker dialed on its own scheme takes no HTTP handshake: what those sections write waits unused. */
const HANDSHAKE_ONLY: Partial<Record<ConnectionTransport, readonly string[]>> = {
    mqtt: ['headers', 'params'],
    stomp: ['headers', 'params'],
};

/** Says where a section of a transport reaches less than its rows suggest. */
export function TransportNote({ section, transport }: TransportNoteProps) {
    const messages = useMessages('connections');

    if (HANDSHAKE_ONLY[transport]?.includes(section) !== true) {
        return null;
    }

    return (
        <p className="py-1 text-xs text-text-secondary" data-part="transport-note">
            {messages('webSocketOnly')}
        </p>
    );
}
