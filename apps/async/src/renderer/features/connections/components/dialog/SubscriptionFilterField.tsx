import { Input } from '@mandor/ui';
import { useEffect, useEffectEvent, useState } from 'react';

type SubscriptionFilterFieldProps = {
    filter: string;
    /** What the broker calls the address: a topic filter or a destination. */
    label: string;
    onCommit: (filter: string) => void;
    repeated: boolean;
};

/**
 * The filter of one subscription. It is written when the field is left, not on each key: a
 * filter half typed is another filter, and an open connection would ask the broker for it.
 */
export function SubscriptionFilterField({
    filter,
    label,
    onCommit,
    repeated,
}: SubscriptionFilterFieldProps) {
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
            label={label}
            onKeyDown={(event) => {
                if (event.key === 'Enter') {
                    commit();
                }
            }}
            onLeave={commit}
            onValueChange={setTyped}
            placeholder={label}
            value={typed}
            variant="flat"
        />
    );
}
