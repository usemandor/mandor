import { useMessages } from '@mandor/i18n';

import type { ConnectionMessage } from '../../activity-entry.js';
import { brokerFactsOf } from '../../lib/broker-words.js';

type BrokerFactsProps = { record: ConnectionMessage };

/** What a message of a broker says beside its payload, in gray at the end of its line. A long
 * reason is cut before it takes the room of the payload; the detail says it whole. */
export function BrokerFacts({ record }: BrokerFactsProps) {
    const messages = useMessages('connections');
    const facts = brokerFactsOf(record, messages);

    if (facts.length === 0) {
        return null;
    }

    return (
        <span className="max-w-2/5 min-w-0 truncate text-text-secondary" data-part="broker-facts">
            {facts.join(' · ')}
        </span>
    );
}
