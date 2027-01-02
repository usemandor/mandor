import { useMessages } from '@mandor/i18n';

import type { ConnectionMessage } from '../../activity-entry.js';
import { brokerFactsOf } from '../../lib/broker-words.js';

type BrokerFactsProps = { record: ConnectionMessage };

/** What a message of a broker says beside its payload, in gray at the end of its line. A long
 * reason is cut before it takes the room of the payload, and a narrow log leaves them out: the
 * detail says them whole, and a refusal is told by its mark. */
export function BrokerFacts({ record }: BrokerFactsProps) {
    const messages = useMessages('connections');
    const facts = brokerFactsOf(record, messages);

    if (facts.length === 0) {
        return null;
    }

    return (
        <span
            className="hidden max-w-2/5 min-w-0 truncate text-text-secondary @sm:inline"
            data-part="broker-facts"
        >
            {facts.join(' · ')}
        </span>
    );
}
