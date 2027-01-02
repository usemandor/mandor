import { useMessages } from '@mandor/i18n';
import { CONNECTION_MAXIMA, type Connection, type MqttLastWill } from '@mandor/schema';
import { Input, NumberInput, Select, SettingRow, Switch } from '@mandor/ui';

import type { ConnectionWrite } from '../../lib/pending-connection-write.js';
import { qosChoiceOf, QOS_CHOICES } from '../../lib/qos-choices.js';
import { shownWill } from '../../lib/shown-will.js';
import { writtenWill } from '../../lib/written-will.js';

type MqttWillSectionProps = {
    connection: Connection;
    onConnectionChange: (changes: ConnectionWrite) => void;
};

/** What the broker publishes for a client that went without saying goodbye. */
export function MqttWillSection({ connection, onConnectionChange }: MqttWillSectionProps) {
    const messages = useMessages('connections');
    const will = connection.mqtt?.will;
    const shown = shownWill(will);

    function write(part: Partial<MqttLastWill>): void {
        onConnectionChange({ mqtt: { ...connection.mqtt, will: writtenWill(will, part) } });
    }

    return (
        <div className="flex min-w-0 flex-col gap-gap-group" data-part="last-will-settings">
            <SettingRow help={messages('willTopicHelp')} label={messages('willTopic')}>
                <Input
                    label={messages('willTopic')}
                    onValueChange={(topic) => {
                        write({ topic });
                    }}
                    value={shown.topic}
                />
            </SettingRow>
            <SettingRow label={messages('willPayload')}>
                <Input
                    label={messages('willPayload')}
                    onValueChange={(payload) => {
                        write({ payload });
                    }}
                    value={shown.payload}
                />
            </SettingRow>
            <SettingRow label={messages('willQos')}>
                <Select
                    label={messages('willQos')}
                    onValueChange={(choice) => {
                        write({ qos: qosChoiceOf(choice) });
                    }}
                    options={QOS_CHOICES.map(({ label, value }) => ({
                        label: messages(label),
                        value,
                    }))}
                    value={shown.qos}
                />
            </SettingRow>
            <SettingRow label={messages('willRetain')}>
                <Switch
                    checked={shown.retain}
                    label={messages('willRetain')}
                    onCheckedChange={(retain) => {
                        write({ retain });
                    }}
                />
            </SettingRow>
            <SettingRow help={messages('willDelayHelp')} label={messages('willDelay')}>
                <NumberInput
                    label={messages('willDelay')}
                    max={CONNECTION_MAXIMA.mqtt.sessionExpirySeconds}
                    onNumber={(delaySeconds) => {
                        write({ delaySeconds });
                    }}
                    unit={messages('unitSeconds')}
                    value={shown.delaySeconds}
                />
            </SettingRow>
        </div>
    );
}
