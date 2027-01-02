import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AnswerCard } from '../../../src/renderer/response/AnswerCard.js';
import { EventsView } from '../../../src/renderer/response/EventsView.js';
import type { HeardEvent } from '../../../src/renderer/response/lib/heard-events.js';
import { AppProviders } from '../support/app-providers.js';

const AT = new Date(2026, 0, 1, 13, 4, 5, 67).getTime();

const EVENTS: readonly HeardEvent[] = [
    { at: AT, data: '{"n":1}', event: 'tick', eventId: '41', seq: 1 },
    { data: 'plain\n  text', seq: 2 },
];

afterEach(cleanup);

function card(answer: string, events: readonly HeardEvent[] = EVENTS) {
    return (
        <AnswerCard answer={answer} label="Response">
            <EventsView listed={{ arriving: false, dropped: 0, events, oversized: 0 }} />
        </AnswerCard>
    );
}

function detail(): HTMLElement {
    return screen.getByRole('region', { name: 'Event' });
}

function press(name: string): void {
    fireEvent.click(screen.getByRole('option', { name }));
}

async function shownText(): Promise<string> {
    const editor = await editorAt(0);

    return editor.text();
}

describe('the card of an answer and the one of its open event (AnswerCard)', () => {
    it('is the answer alone until an event is opened', () => {
        render(card('one'), { wrapper: AppProviders });

        expect(screen.getByRole('region', { name: 'Response' })).toBeVisible();
        expect(screen.queryByRole('region', { name: 'Event' })).toBeNull();
        expect(screen.queryByRole('separator')).toBeNull();
    });

    it('lays out what the event carries, under its name, weight, moment and id', async () => {
        render(card('one'), { wrapper: AppProviders });
        press('{"n":1}');

        expect(await shownText()).toBe('{\n    "n": 1\n}');
        expect(within(detail()).getByText('tick')).toBeVisible();
        expect(detail().querySelector('[data-part="event-facts"]')).toHaveTextContent(
            '7 B · 13:04:05.067 · id 41',
        );
    });

    it('shows an event that is no JSON as it came, and one at a time', async () => {
        render(card('one'), { wrapper: AppProviders });
        press('{"n":1}');
        press('plain text');

        expect(await shownText()).toBe('plain\n  text');
        expect(screen.getAllByRole('option', { selected: true })).toHaveLength(1);
    });

    it('closes from its band', () => {
        render(card('one'), { wrapper: AppProviders });
        press('{"n":1}');
        fireEvent.click(within(detail()).getByRole('button', { name: 'Close the event' }));

        expect(screen.queryByRole('region', { name: 'Event' })).toBeNull();
        expect(screen.queryByRole('option', { selected: true })).toBeNull();
    });

    /** The sections of an answer: the headers have no list, so nothing of it stands under them. */
    it('goes with the list while another section is read, and comes back with it', () => {
        const { rerender } = render(card('one'), { wrapper: AppProviders });

        press('{"n":1}');
        rerender(
            <AnswerCard answer="one" label="Response">
                <p>headers</p>
            </AnswerCard>,
        );

        expect(screen.queryByRole('region', { name: 'Event' })).toBeNull();

        rerender(card('one'));

        expect(detail()).toBeVisible();
    });

    it('starts the next answer with nothing open', () => {
        const { rerender } = render(card('one'), { wrapper: AppProviders });

        press('{"n":1}');
        rerender(card('two'));

        expect(screen.queryByRole('region', { name: 'Event' })).toBeNull();
    });

    /** The oldest are let go as a stream runs; the one being read stays until its reader closes it. */
    it('keeps an open event that the list let go', () => {
        const { rerender } = render(card('one'), { wrapper: AppProviders });

        press('{"n":1}');
        act(() => {
            rerender(card('one', EVENTS.slice(1)));
        });

        expect(within(detail()).getByText('tick')).toBeVisible();
    });
});
