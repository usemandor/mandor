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
            {shown.map(({ name, values }) => (
                <div
                    className="flex min-w-0 items-baseline gap-gap-control"
                    data-part="broker-property"
                    key={name}
                >
                    <dt className="shrink-0 text-text-secondary">{messages(name)}</dt>
                    <PropertyValues values={values} />
                </div>
            ))}
        </dl>
    );
}

/**
 * The values under one name, a line for each: a header or a user property may repeat. A long one
 * wraps, since nowhere else says it whole.
 */
function PropertyValues({ values }: { values: readonly string[] }) {
    return (
        <dd className="flex min-w-0 flex-col text-text-primary">
            {[...values.entries()].map(([at, value]) => (
                <span className="min-w-0 break-all whitespace-pre-wrap" key={at}>
                    {value}
                </span>
            ))}
        </dd>
    );
}
