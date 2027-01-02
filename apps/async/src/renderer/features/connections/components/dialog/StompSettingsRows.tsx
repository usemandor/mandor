import { useMessages } from '@mandor/i18n';
import {
    type Connection,
    CONNECTION_MAXIMA,
    type Environment,
    resolvedStomp,
    STOMP_VERSION_CHOICES,
    type StompOptions,
    type StompVersionChoice,
    type Variable,
} from '@mandor/schema';
import { Input, NumberInput, Select, SettingRow } from '@mandor/ui';

import { UserProperties } from '../../../../editor/UserProperties.js';
import { useConnectionOverrides } from '../../hooks/useConnectionOverrides.js';
import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { MessageSizeRow } from './MessageSizeRow.js';
import { VerifyCertificateRow } from './VerifyCertificateRow.js';

/** The two beats of a connection: the one this side offers and the one asked of the broker. */
const HEARTBEATS = [
    { field: 'heartbeatOutMs', help: 'heartbeatOutHelp', label: 'heartbeatOut' },
    { field: 'heartbeatInMs', help: 'heartbeatInHelp', label: 'heartbeatIn' },
] as const;

type StompSettingsRowsProps = {
    connection: Connection;
    environment: Environment | undefined;
    onConnectionChange: (changes: ConnectionWrite) => void;
    onVariablesChange: (variables: readonly Variable[]) => void;
};

/**
 * The rows a STOMP connection dials with: the version and the host asked of the broker, the
 * beats, the limits of the line and the headers of its CONNECT. Every change writes the stomp group as the file has it.
 */
export function StompSettingsRows({
    connection,
    environment,
    onConnectionChange,
    onVariablesChange,
}: StompSettingsRowsProps) {
    const messages = useMessages('connections');
    const stomp = resolvedStomp(connection);
    const limits = useConnectionOverrides('websocket', connection.stomp ?? {}, (next) => {
        onConnectionChange({ stomp: next });
    });

    function write(part: Partial<StompOptions>): void {
        onConnectionChange({ stomp: { ...connection.stomp, ...part } });
    }

    function versionLabel(choice: StompVersionChoice): string {
        if (choice === 'negotiate') {
            return messages('stompNegotiate');
        }

        return `STOMP ${choice}`;
    }

    return (
        <>
            <SettingRow label={messages('protocolVersion')}>
                <Select
                    label={messages('protocolVersion')}
                    onValueChange={(version) => {
                        write({ version });
                    }}
                    options={STOMP_VERSION_CHOICES.map((choice) => ({
                        label: versionLabel(choice),
                        value: choice,
                    }))}
                    value={stomp.version}
                />
            </SettingRow>
            <SettingRow help={messages('stompHostHelp')} label={messages('stompHost')}>
                <Input
                    label={messages('stompHost')}
                    onValueChange={(host) => {
                        write({ host });
                    }}
                    value={stomp.host}
                />
            </SettingRow>
            {HEARTBEATS.map(({ field, help, label }) => (
                <SettingRow help={messages(help)} key={field} label={messages(label)}>
                    <NumberInput
                        label={messages(label)}
                        max={CONNECTION_MAXIMA.stomp[field]}
                        onNumber={(value) => {
                            write({ [field]: value });
                        }}
                        unit={messages('unitMs')}
                        value={stomp[field]}
                    />
                </SettingRow>
            ))}
            <MessageSizeRow editing={limits} />
            <VerifyCertificateRow editing={limits} scheme="stomps / wss" />
            <UserProperties
                environment={environment}
                onChange={(connectHeaders) => {
                    write({ connectHeaders });
                }}
                onVariablesChange={onVariablesChange}
                properties={connection.stomp?.connectHeaders}
                title={messages('connectHeaders')}
            />
        </>
    );
}
