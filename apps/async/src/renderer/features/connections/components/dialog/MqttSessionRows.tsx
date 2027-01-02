import { useMessages } from '@mandor/i18n';
import {
    type Connection,
    CONNECTION_MAXIMA,
    MQTT_VERSIONS,
    type MqttOptions,
    type MqttVersionChoice,
    resolvedMqtt,
} from '@mandor/schema';
import { Input, NumberInput, Select, SettingRow, Switch } from '@mandor/ui';
import { useStore } from 'zustand';

import { liveBrokerStore } from '../../live-broker-store.js';

/** What each version does not send of the rows below, said beside the choice. */
const VERSION_HELP: Record<MqttVersionChoice, 'mqttVersionLegacyHelp' | undefined> = {
    '3.1.1': 'mqttVersionLegacyHelp',
    '5': undefined,
};

type MqttSessionRowsProps = {
    connection: Connection;
    onWrite: (part: Partial<MqttOptions>) => void;
};

/** The version spoken and the session kept with the broker: who the client says it is. */
export function MqttSessionRows({ connection, onWrite }: MqttSessionRowsProps) {
    const messages = useMessages('connections');
    const mqtt = resolvedMqtt(connection);
    const versionHelp = VERSION_HELP[mqtt.version];

    return (
        <>
            <SettingRow
                help={versionHelp === undefined ? undefined : messages(versionHelp)}
                label={messages('protocolVersion')}
            >
                <Select
                    label={messages('protocolVersion')}
                    onValueChange={(version) => {
                        onWrite({ version });
                    }}
                    options={MQTT_VERSIONS.map((entry) => ({
                        label: `MQTT ${entry}`,
                        value: entry,
                    }))}
                    value={mqtt.version}
                />
            </SettingRow>
            <ClientIdRow connectionId={connection.id} onWrite={onWrite} written={mqtt.clientId} />
            <SettingRow help={messages('cleanStartHelp')} label={messages('cleanStart')}>
                <Switch
                    checked={mqtt.cleanStart}
                    label={messages('cleanStart')}
                    onCheckedChange={(cleanStart) => {
                        onWrite({ cleanStart });
                    }}
                />
            </SettingRow>
            <SettingRow help={messages('sessionExpiryHelp')} label={messages('sessionExpiry')}>
                <NumberInput
                    label={messages('sessionExpiry')}
                    max={CONNECTION_MAXIMA.mqtt.sessionExpirySeconds}
                    onNumber={(sessionExpirySeconds) => {
                        onWrite({ sessionExpirySeconds });
                    }}
                    unit={messages('unitSeconds')}
                    value={mqtt.sessionExpirySeconds}
                />
            </SettingRow>
            <SettingRow help={messages('mqttKeepaliveHelp')} label={messages('mqttKeepalive')}>
                <NumberInput
                    label={messages('mqttKeepalive')}
                    max={CONNECTION_MAXIMA.mqtt.keepaliveSeconds}
                    onNumber={(keepaliveSeconds) => {
                        onWrite({ keepaliveSeconds });
                    }}
                    unit={messages('unitSeconds')}
                    value={mqtt.keepaliveSeconds}
                />
            </SettingRow>
        </>
    );
}

type ClientIdRowProps = {
    connectionId: string;
    onWrite: MqttSessionRowsProps['onWrite'];
    written: string;
};

/** With no id of its own, the row says which one the last connection went by. */
function ClientIdRow({ connectionId, onWrite, written }: ClientIdRowProps) {
    const messages = useMessages('connections');
    const used = useStore(liveBrokerStore, (state) => state.byConnection[connectionId]?.clientId);
    const help =
        written === '' && used !== undefined
            ? messages('clientIdUsed', { clientId: used })
            : messages('clientIdHelp');

    return (
        <SettingRow help={help} label={messages('clientId')}>
            <Input
                label={messages('clientId')}
                onValueChange={(clientId) => {
                    onWrite({ clientId });
                }}
                value={written}
            />
        </SettingRow>
    );
}
