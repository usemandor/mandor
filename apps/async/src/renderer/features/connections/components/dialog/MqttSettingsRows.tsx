import type { Connection, MqttOptions } from '@mandor/schema';

import { useConnectionOverrides } from '../../hooks/useConnectionOverrides.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { MessageSizeRow } from './MessageSizeRow.js';
import { MqttAlpnRow } from './MqttAlpnRow.js';
import { MqttSessionRows } from './MqttSessionRows.js';
import { VerifyCertificateRow } from './VerifyCertificateRow.js';

type MqttSettingsRowsProps = {
    connection: Connection;
    onConnectionChange: (changes: ConnectionWrite) => void;
};

/**
 * The rows an MQTT connection dials with: the session it keeps with its broker and the limits of
 * the line. Every change writes the mqtt group as the file has it, so what a row does not touch
 * stays as it was.
 */
export function MqttSettingsRows({ connection, onConnectionChange }: MqttSettingsRowsProps) {
    const limits = useConnectionOverrides('websocket', connection.mqtt ?? {}, (mqtt) => {
        onConnectionChange({ mqtt });
    });

    function write(part: Partial<MqttOptions>): void {
        onConnectionChange({ mqtt: { ...connection.mqtt, ...part } });
    }

    return (
        <>
            <MqttSessionRows connection={connection} onWrite={write} />
            <MessageSizeRow editing={limits} />
            <VerifyCertificateRow editing={limits} scheme="mqtts / wss" />
            <MqttAlpnRow alpn={connection.mqtt?.alpn} onWrite={write} />
        </>
    );
}
