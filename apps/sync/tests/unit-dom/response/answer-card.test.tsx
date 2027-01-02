import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AnswerCard } from '../../../src/renderer/response/AnswerCard.js';
import { EventsView } from '../../../src/renderer/response/EventsView.js';
import { EventSourceContext } from '../../../src/renderer/response/lib/event-source.js';
import type { HeardEvent } from '../../../src/renderer/response/lib/heard-events.js';
import { AppProviders } from '../support/app-providers.js';

const AT = new Date(2026, 0, 1, 13, 4, 5, 67).getTime();

const EVENTS: readonly HeardEvent[] = [
    { at: AT, data: '{"n":1}', event: 'tick', eventId: '41', seq: 1, sinceMs: 203 },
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

    it('lays out what the event carries, under which one it is, its weight, moment and id', async () => {
        render(card('one'), { wrapper: AppProviders });
        press('{"n":1}');

        expect(await shownText()).toBe('{\n    "n": 1\n}');
        expect(within(detail()).getByText('tick')).toBeVisible();
        expect(detail().querySelector('[data-part="event-facts"]')).toHaveTextContent(
            'Event 1tick7 B · 13:04:05.067 · id 41 · +203 ms',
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

    it('keeps the open event while the search finds none of them (useListedEvents)', () => {
        render(card('one'), { wrapper: AppProviders });
        press('{"n":1}');

        const field = screen.getByRole('searchbox', { name: 'Search' });

        field.textContent = 'nowhere';
        fireEvent.input(field);

        expect(screen.queryByRole('option')).toBeNull();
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

/** The last part of the answer of a refused call is how it ended, which the server never «sent». */
describe('the end of a gRPC call among its messages', () => {
    const REFUSED = {
        code: 5,
        details: [] as unknown[],
        message: 'no such feed',
        status: 'NOT_FOUND',
    };

    function drawCall(ending: unknown, source: 'call' | 'stream' = 'call'): void {
        const events = [
            { data: '{"n":1}', seq: 1 },
            { data: JSON.stringify(ending), event: 'status', seq: 2 },
        ];

        render(<EventSourceContext value={source}>{card('one', events)}</EventSourceContext>, {
            wrapper: AppProviders,
        });
    }

    it('reads as the end in its line, and counts as no message', () => {
        drawCall(REFUSED);

        expect(
            screen.getByRole('option', { name: 'Call ended · NOT_FOUND (5) · no such feed' }),
        ).toBeVisible();
        expect(screen.getByRole('img', { name: 'Call ended' })).toBeVisible();
        expect(document.querySelector('[data-part="events-count"]')).toHaveTextContent(/^1$/u);
        expect(screen.getByText('Messages')).toBeVisible();
    });

    it('opens on its status and what the server said, not on the text of it', () => {
        drawCall(REFUSED);
        press('Call ended · NOT_FOUND (5) · no such feed');

        expect(within(detail()).getByText('NOT_FOUND (5)')).toBeVisible();
        expect(within(detail()).getByText('no such feed')).toBeVisible();
        expect(detail().querySelector('[data-part="event-facts"]')).toHaveTextContent(
            /^Call ended$/u,
        );
        expect(detail().querySelector('[data-part="event-reader"]')).toBeNull();
    });

    it('is found by the search, and is still no message of the ones it counts', () => {
        drawCall(REFUSED);

        const field = screen.getByRole('searchbox', { name: 'Search' });

        field.textContent = 'not_found';
        fireEvent.input(field);

        expect(screen.getAllByRole('option')).toHaveLength(1);
        expect(document.querySelector('[data-part="events-count"]')).toHaveTextContent(/^0 \/ 1$/u);
    });

    it('lays out what the server added to its status', async () => {
        drawCall({ ...REFUSED, details: [{ reason: 'QUOTA' }], message: '' });
        press('Call ended · NOT_FOUND (5)');

        expect(await shownText()).toContain('"reason": "QUOTA"');
    });

    it('names its messages by their number', () => {
        drawCall(REFUSED);
        press('{"n":1}');

        expect(within(detail()).getByText('Message 1')).toBeVisible();
    });

    it('is an event like any other when a server of events names one that way', () => {
        drawCall(REFUSED, 'stream');

        expect(screen.queryByRole('img', { name: 'Call ended' })).toBeNull();
        expect(screen.getByText('status')).toBeVisible();
        expect(document.querySelector('[data-part="events-count"]')).toHaveTextContent(/^2$/u);
    });

    it('is a message when it is no status that can be read', () => {
        drawCall('not a status');

        expect(screen.queryByRole('img', { name: 'Call ended' })).toBeNull();
    });
});
