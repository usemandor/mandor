import type { Connection } from '@mandor/schema';

import { useConnectionOverrides } from '../../hooks/useConnectionOverrides.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { MessageSizeRow } from './MessageSizeRow.js';
import { VerifyCertificateRow } from './VerifyCertificateRow.js';

type SseSettingsRowsProps = {
    connection: Connection;
    onConnectionChange: (changes: ConnectionWrite) => void;
};

/**
 * The rows an event stream dials with: how big one event may be and whether the certificate is
 * checked. Both follow what the app says for a WebSocket until the connection decides.
 */
export function SseSettingsRows({ connection, onConnectionChange }: SseSettingsRowsProps) {
    const limits = useConnectionOverrides('websocket', connection.sse ?? {}, (sse) => {
        onConnectionChange({ sse });
    });

    return (
        <>
            <MessageSizeRow editing={limits} of="event" />
            <VerifyCertificateRow editing={limits} scheme="https" />
        </>
    );
}
