import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AnswerCard } from '../../../src/renderer/response/AnswerCard.js';
import { EventsList } from '../../../src/renderer/response/EventsList.js';
import type { HeardEvent } from '../../../src/renderer/response/lib/heard-events.js';
import { AppProviders } from '../support/app-providers.js';

afterEach(cleanup);

function events(count: number, from = 1): HeardEvent[] {
    return Array.from({ length: count }, (_, index) => ({
        data: `event ${String(from + index)}`,
        seq: from + index,
    }));
}

function listOf(listed: readonly HeardEvent[]) {
    return (
        <AnswerCard answer="one" label="Response">
            <EventsList arriving={false} events={listed} />
        </AnswerCard>
    );
}

function option(seq: number): HTMLElement {
    return screen.getByRole('option', { name: `event ${String(seq)}` });
}

describe('the events of an answer, one line each (EventsList)', () => {
    it('draws a screenful of a long list and not the whole of it', () => {
        render(listOf(events(5_000)), { wrapper: AppProviders });

        expect(screen.getAllByRole('option').length).toBeLessThan(40);
        expect(option(1)).toBeVisible();
    });

    it('closes the open event when it is pressed again', () => {
        render(listOf(events(3)), { wrapper: AppProviders });

        fireEvent.click(option(2));
        expect(option(2)).toHaveAttribute('aria-selected', 'true');

        fireEvent.click(option(2));
        expect(option(2)).toHaveAttribute('aria-selected', 'false');
        expect(screen.queryByRole('region', { name: 'Event' })).toBeNull();
    });

    /** The oldest are let go as a stream runs: the open one is a place in it, not in the list. */
    it('keeps the same event open when older ones are let go', () => {
        const { rerender } = render(listOf(events(5)), { wrapper: AppProviders });

        fireEvent.click(option(4));
        rerender(listOf(events(5, 3)));

        expect(option(4)).toHaveAttribute('aria-selected', 'true');
        expect(screen.getAllByRole('option', { selected: true })).toHaveLength(1);
    });
});
