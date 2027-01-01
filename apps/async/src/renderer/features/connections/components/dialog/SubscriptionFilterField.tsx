import { useMessages } from '@mandor/i18n';
import { Input } from '@mandor/ui';
import { useEffect, useEffectEvent, useState } from 'react';

type SubscriptionFilterFieldProps = {
    filter: string;
    onCommit: (filter: string) => void;
    repeated: boolean;
};

/**
 * The filter of one subscription. It is written when the field is left, not on each key: a
 * filter half typed is another filter, and an open connection would ask the broker for it.
 */
export function SubscriptionFilterField({
    filter,
    onCommit,
    repeated,
}: SubscriptionFilterFieldProps) {
    const messages = useMessages('connections');
    const [typed, setTyped] = useState(filter);

    function commit(): void {
        if (typed !== filter) {
            onCommit(typed);
        }
    }

    // A dialog closed with the caret here takes the field away without ever leaving it.
    const flush = useEffectEvent(commit);

    useEffect(
        () => () => {
            flush();
        },
        [],
    );

    return (
        <Input
            className="w-full"
            invalid={repeated}
            label={messages('subscriptionFilter')}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    commit();
                }
            }}
            onLeave={commit}
            onValueChange={setTyped}
            placeholder={messages('subscriptionFilter')}
            value={typed}
            variant="flat"
        />
    );
}
