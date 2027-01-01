import type { IconName } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import type { ConnectionTransport } from '@mandor/schema';
import { EditorRailButton, EditorRailPalette } from '@mandor/ui';

import type { ComposerPublish } from '../events/composer-events-store.js';

const QOS_LEVELS = [0, 1, 2] as const;

const CHOICES = {
    0: { icon: 'arrow-outbound', name: 'qosAtMostOnce' },
    1: { icon: 'check', name: 'qosAtLeastOnce' },
    2: { icon: 'check-all', name: 'qosExactlyOnce' },
} as const satisfies Record<(typeof QOS_LEVELS)[number], { icon: IconName; name: string }>;

type PublishOptionsProps = {
    onChange: (part: ComposerPublish) => void;
    publish: ComposerPublish | undefined;
    transport: ConnectionTransport;
};

/** How a broker is to deliver the message: only a transport with a broker has the choice. */
export function PublishOptions({ onChange, publish, transport }: PublishOptionsProps) {
    const messages = useMessages('connections');
    const qos = publish?.qos ?? 0;
    const retain = publish?.retain === true;

    if (transport !== 'mqtt') {
        return null;
    }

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
