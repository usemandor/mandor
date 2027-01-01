import type { IconName } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { EditorRailButton, EditorRailPalette } from '@mandor/ui';
import type { ComponentType } from 'react';

import type { ComposerPublish } from '../events/composer-events-store.js';

const QOS_LEVELS = [0, 1, 2] as const;

const CHOICES = {
    0: { icon: 'arrow-outbound', name: 'qosAtMostOnce' },
    1: { icon: 'check', name: 'qosAtLeastOnce' },
    2: { icon: 'check-all', name: 'qosExactlyOnce' },
} as const satisfies Record<(typeof QOS_LEVELS)[number], { icon: IconName; name: string }>;

type ChoiceProps = {
    onChange: (part: ComposerPublish) => void;
    publish: ComposerPublish | undefined;
};

/** What each broker lets a person choose about the delivery; a transport without one has none. */
const OPTIONS: Partial<Record<ConnectionTransport, ComponentType<ChoiceProps>>> = {
    mqtt: MqttOptions,
    stomp: StompOptions,
};

type PublishOptionsProps = ChoiceProps & { transport: ConnectionTransport };

/** How a broker is to deliver the message: only a transport with a broker has the choice. */
export function PublishOptions({ onChange, publish, transport }: PublishOptionsProps) {
    const Options = OPTIONS[transport] ?? NoOptions;

    return <Options onChange={onChange} publish={publish} />;
}

function NoOptions() {
    return null;
}

function MqttOptions({ onChange, publish }: ChoiceProps) {
    const messages = useMessages('connections');
    const qos = publish?.qos ?? 0;
    const retain = publish?.retain === true;

    return (
        <>
            <EditorRailPalette
                detail={messages(CHOICES[qos].name)}
                groups={[
                    {
                        label: messages('qosLevel'),
                        options: QOS_LEVELS.map((level) => ({
                            icon: CHOICES[level].icon,
                            label: messages(CHOICES[level].name),
                            value: String(level),
                        })),
                    },
                ]}
                icon={CHOICES[qos].icon}
                label={messages('qosLevel')}
                onValueChange={(value) => {
                    const next = QOS_LEVELS.find((level) => String(level) === value);

                    onChange({ qos: next });
                }}
                value={String(qos)}
            />
            <EditorRailButton
                active={retain}
                icon="pin"
                label={messages('retainMessage')}
                onClick={() => {
                    onChange({ retain: !retain });
                }}
            />
        </>
    );
}

/** A receipt is asked for unless the person turns it off. */
function StompOptions({ onChange, publish }: ChoiceProps) {
    const messages = useMessages('connections');
    const receipt = publish?.receipt !== false;

    return (
        <EditorRailButton
            active={receipt}
            icon="check"
            label={messages('askReceipt')}
            onClick={() => {
                onChange({ receipt: !receipt });
            }}
        />
    );
}
