import { useMessages } from '@mandor/i18n';
import { CONNECTION_MAXIMA, type MqttLastWill, type MqttOptions } from '@mandor/schema';
import { Input, NumberInput, Select, SettingRow, Switch } from '@mandor/ui';

import { qosChoiceOf, QOS_CHOICES } from '../../lib/qos-choices.js';
import { writtenWill } from '../../lib/written-will.js';

type MqttWillRowsProps = {
    onWrite: (part: Partial<MqttOptions>) => void;
    will: MqttLastWill | undefined;
};

/** What the broker publishes for a client that went without saying goodbye. */
export function MqttWillRows({ onWrite, will }: MqttWillRowsProps) {
    const messages = useMessages('connections');

    function write(part: Partial<MqttLastWill>): void {
        onWrite({ will: writtenWill(will, part) });
    }

    return (
        <>
            <SettingRow help={messages('willTopicHelp')} label={messages('willTopic')}>
                <Input
                    label={messages('willTopic')}
                    onValueChange={(topic) => {
                        write({ topic });
                    }}
                    value={will?.topic ?? ''}
                />
            </SettingRow>
            <SettingRow label={messages('willPayload')}>
                <Input
                    label={messages('willPayload')}
                    onValueChange={(payload) => {
                        write({ payload });
                    }}
                    value={will?.payload ?? ''}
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
                    value={String(will?.qos ?? 0)}
                />
            </SettingRow>
            <SettingRow label={messages('willRetain')}>
                <Switch
                    checked={will?.retain === true}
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
                    value={will?.delaySeconds ?? 0}
                />
            </SettingRow>
        </>
    );
}
