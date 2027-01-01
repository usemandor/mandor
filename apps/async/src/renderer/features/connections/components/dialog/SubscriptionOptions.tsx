import { useMessages } from '@mandor/i18n';
import type { MqttSubscriptionEntry } from '@mandor/schema';
import { IconButton, Popover, PopoverPanel, PopoverTrigger, Select, Switch } from '@mandor/ui';

import { qosChoiceOf } from '../../lib/qos-choices.js';

type SubscriptionOptionsProps = {
    onChange: (part: MqttSubscriptionEntry) => void;
    options: MqttSubscriptionEntry | undefined;
};

const RETAIN_HANDLING: readonly {
    label: 'retainAlways' | 'retainNever' | 'retainOnNew';
    value: string;
}[] = [
    { label: 'retainAlways', value: '0' },
    { label: 'retainOnNew', value: '1' },
    { label: 'retainNever', value: '2' },
];

/** What only MQTT 5 takes to subscribe, behind one button of the row: most leave it alone. */
export function SubscriptionOptions({ onChange, options }: SubscriptionOptionsProps) {
    const messages = useMessages('connections');

    return (
        <Popover>
            <PopoverTrigger>
                <IconButton icon="sliders" label={messages('subscriptionOptions')} size="sm" />
            </PopoverTrigger>
            <PopoverPanel align="end" label={messages('subscriptionOptions')}>
                <div
                    className="flex flex-col items-start gap-gap-control"
                    data-part="subscription-options"
                >
                    <p className="text-xs text-text-secondary">{messages('subscriptionOptions')}</p>
                    <Switch
                        checked={options?.noLocal === true}
                        label={messages('noLocal')}
                        onCheckedChange={(noLocal) => {
                            onChange({ noLocal });
                        }}
                        withLabel
                    />
                    <Switch
                        checked={options?.retainAsPublished === true}
                        label={messages('retainAsPublished')}
                        onCheckedChange={(retainAsPublished) => {
                            onChange({ retainAsPublished });
                        }}
                        withLabel
                    />
                    <p className="text-xs text-text-secondary">{messages('retainHandling')}</p>
                    <Select
                        className="w-full"
                        label={messages('retainHandling')}
                        onValueChange={(choice) => {
                            onChange({ retainHandling: qosChoiceOf(choice) });
                        }}
                        options={RETAIN_HANDLING.map(({ label, value }) => ({
                            label: messages(label),
                            value,
                        }))}
                        value={String(options?.retainHandling ?? 0)}
                    />
                </div>
            </PopoverPanel>
        </Popover>
    );
}
