import type { SubscriptionColor } from '@mandor/schema';
import { cn } from '@mandor/ui';

import { SUBSCRIPTION_TONES } from '../../lib/subscription-tones.js';

type SubscriptionSwatchProps = { color: SubscriptionColor | undefined };

/** The dot of the color of a subscription; nothing for one with none. */
export function SubscriptionSwatch({ color }: SubscriptionSwatchProps) {
    if (color === undefined) {
        return null;
    }

    return (
        <span
            aria-hidden="true"
            className={cn('size-2 shrink-0 rounded-full bg-current', SUBSCRIPTION_TONES[color])}
            data-part="subscription-swatch"
        />
    );
}
