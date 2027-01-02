import { SUBSCRIPTION_COLORS } from '@mandor/schema';
import { allByPart, byPart } from '@mandor/ui/testing';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SubscriptionSwatch } from '../../../../../../src/renderer/features/connections/components/dialog/SubscriptionSwatch.js';
import { SUBSCRIPTION_TONES } from '../../../../../../src/renderer/features/connections/lib/subscription-tones.js';

describe('the dot of a subscription (SubscriptionSwatch)', () => {
    it('draws nothing for a subscription with no color', () => {
        render(<SubscriptionSwatch color={undefined} />);

        expect(allByPart('subscription-swatch')).toHaveLength(0);
    });

    it.each(SUBSCRIPTION_COLORS)('draws one in %s with its ink, kept from readers', (color) => {
        render(<SubscriptionSwatch color={color} />);

        expect(byPart('subscription-swatch')).toHaveClass(SUBSCRIPTION_TONES[color]);
        expect(byPart('subscription-swatch')).toHaveAttribute('aria-hidden', 'true');
    });
});
