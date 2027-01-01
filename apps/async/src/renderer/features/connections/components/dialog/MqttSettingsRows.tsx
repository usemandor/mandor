import type { Connection, Environment, MqttOptions, Variable } from '@mandor/schema';

import { UserProperties } from '../../../../editor/UserProperties.js';
import { useConnectionOverrides } from '../../hooks/useConnectionOverrides.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { MessageSizeRow } from './MessageSizeRow.js';
import { MqttAlpnRow } from './MqttAlpnRow.js';
import { MqttSessionRows } from './MqttSessionRows.js';
import { MqttWillRows } from './MqttWillRows.js';
import { VerifyCertificateRow } from './VerifyCertificateRow.js';

type MqttSettingsRowsProps = {
    connection: Connection;
    environment: Environment | undefined;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/**
 * The rows an MQTT connection dials with: the session it keeps with its broker, the limits of
 * the line, what travels with the CONNECT and the last will. Every change writes the mqtt group
 * as the file has it, so what a row does not touch stays as it was.
 */
export function MqttSettingsRows({
    connection,
    environment,
    onConnectionChange,
    onVariablesChange,
}: MqttSettingsRowsProps) {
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
            <UserProperties
                environment={environment}
                onChange={(userProperties) => {
                    write({ userProperties });
                }}
                onVariablesChange={onVariablesChange}
                properties={connection.mqtt?.userProperties}
            />
            <MqttWillRows onWrite={write} will={connection.mqtt?.will} />
        </>
    );
}
