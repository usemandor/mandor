import { byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ActivityLine } from '../../../../../src/renderer/activity/components/row/ActivityLine.js';
import { AppProviders } from '../../../support/app-providers.js';

const AT = 1_700_000_000_000;

/** The two columns every line ends with: the weight, then the moment. */
function endColumns(): Element[] {
    return [...byPart('activity-row').children].slice(-2);
}

describe('one line of the activity', () => {
    it('ends in the weight and the moment, in columns of the same width on every line', () => {
        render(
            <AppProviders>
                <ActivityLine at={AT} bytes={12_712} part="activity-row">
                    <span>detail</span>
                </ActivityLine>
            </AppProviders>,
        );

        const [weight, time] = endColumns();

        expect(weight).toHaveTextContent('12.7 kB');
        expect(weight).toHaveClass('w-14', 'shrink-0', 'text-end');
        expect(time).toHaveClass('w-14', 'shrink-0', 'text-end');
        expect(screen.getByRole('time')).toHaveAttribute('dateTime', new Date(AT).toISOString());
    });

    /** A line with nothing to weigh keeps the column, so the moment stays where it is. */
    it('keeps the column of the weight empty for what never crossed the wire', () => {
        render(
            <AppProviders>
                <ActivityLine at={AT} part="activity-row">
                    <span>detail</span>
                </ActivityLine>
            </AppProviders>,
        );

        const [weight] = endColumns();

        expect(weight).toBeEmptyDOMElement();
        expect(weight).toHaveClass('w-14');
        expect(weight).toHaveAttribute('aria-hidden', 'true');
    });

    it('says on itself which way it went and whether it answers or was lost', () => {
        render(
            <AppProviders>
                <ActivityLine
                    at={AT}
                    marks={{ direction: 'out', lost: true, reply: true }}
                    part="activity-row"
                >
                    <span>detail</span>
                </ActivityLine>
            </AppProviders>,
        );

        const line = byPart('activity-row');

        expect(line).toHaveAttribute('data-direction', 'out');
        expect(line).toHaveAttribute('data-lost', 'true');
        expect(line).toHaveAttribute('data-reply', 'true');
    });
});
