import { useMessages } from '@mandor/i18n';
import type { RecordedMessageProperties } from '@mandor/ipc';

import { shownPropertiesOf } from '../../lib/broker-properties.js';

type BrokerPropertiesProps = { properties: RecordedMessageProperties | undefined };

/** What travelled beside the payload of a publish, over the payload; nothing when nothing did. */
export function BrokerProperties({ properties }: BrokerPropertiesProps) {
    const messages = useMessages('connections');
    const shown = shownPropertiesOf(properties);

    if (shown.length === 0) {
        return null;
    }

    return (
        <dl
            className="flex max-h-24 shrink-0 flex-col overflow-y-auto border-b border-border-subtle px-pad-panel py-1 text-xs"
            data-part="broker-properties"
        >
            {shown.map(({ name, value }) => (
                <div
                    className="flex min-w-0 items-baseline gap-gap-control"
                    data-part="broker-property"
                    key={`${name} ${value}`}
                >
                    <dt className="shrink-0 text-text-secondary">{messages(name)}</dt>
                    <dd className="min-w-0 truncate text-text-primary">{value}</dd>
                </div>
            ))}
        </dl>
    );
}
