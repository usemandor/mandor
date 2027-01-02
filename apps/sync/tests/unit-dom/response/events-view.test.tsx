import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EventsView } from '../../../src/renderer/response/EventsView.js';
import type { Heard } from '../../../src/renderer/response/lib/heard-context.js';
import { ResponseBody } from '../../../src/renderer/response/ResponseBody.js';
import { AppProviders } from '../support/app-providers.js';
import { httpResponseWith, textBody } from '../support/http-response.js';

const AT = new Date(2026, 0, 1, 13, 4, 5).getTime();

const HEARD: Heard = {
    arriving: false,
    dropped: 0,
    events: [
        { at: AT, data: '{"n":1}', event: 'tick', seq: 1 },
        { data: 'plain\ntext', seq: 2 },
    ],
    oversized: 0,
};

function draw(listed: Heard): void {
    render(<EventsView listed={listed} />, { wrapper: AppProviders });
}

afterEach(cleanup);

describe('the list of the events of an answer', () => {
    it('draws one line per event, with its name and the hour it arrived at when known', () => {
        draw(HEARD);

        expect(screen.getAllByRole('option')).toHaveLength(2);
        expect(screen.getByText('tick')).toBeVisible();
        expect(screen.getByText('13:04:05')).toBeVisible();
        expect(screen.getByRole('option', { name: 'plain text' })).toBeVisible();
    });

    it.each([
        ['closed', 'The server finished'],
        ['stopped', 'You stopped it'],
        ['cut', 'It was cut off'],
    ] as const)('says at its foot how an answer %s ended', (ending, words) => {
        draw({ ...HEARD, ending });

        expect(screen.getByText(words)).toBeVisible();
    });

    it('says what it left out', () => {
        draw({ ...HEARD, dropped: 2, oversized: 1 });

        expect(
            screen.getByText('2 earlier events are not listed · 1 event too large to list'),
        ).toBeVisible();
    });

    it('says there is nothing yet while it arrives, and nothing at all once it ended', () => {
        draw({ ...HEARD, arriving: true, events: [] });

        expect(screen.getByText('Waiting for the first event')).toBeVisible();

        cleanup();
        draw({ ...HEARD, events: [] });

        expect(screen.getByText('No events')).toBeVisible();
    });

    it('is how a body of events opens, read back from its bytes', () => {
        const response = httpResponseWith({
            body: textBody('data: one\n\ndata: two\n\n'),
            headers: [['content-type', 'text/event-stream']],
        });

        render(<ResponseBody resource="events" response={response} />, { wrapper: AppProviders });

        expect(screen.getAllByRole('option')).toHaveLength(2);
        expect(screen.getByRole('option', { name: 'two' })).toBeVisible();
    });
});

describe('finding an event of an answer (EventsHead)', () => {
    function search(text: string): void {
        const field = screen.getByRole('searchbox', { name: 'Search' });

        field.textContent = text;
        fireEvent.input(field);
    }

    it('counts every event that came, the ones no longer listed too', () => {
        draw({ ...HEARD, dropped: 12_000 });

        expect(document.querySelector('[data-part="events-count"]')).toHaveTextContent('12,002');
    });

    it.each([
        ['what it carries', 'PLAIN', 'plain text'],
        ['its name', 'tick', '{"n":1}'],
    ])('leaves the ones that say it in %s, and how many of all', (_where, text, name) => {
        draw(HEARD);
        search(text);

        expect(screen.getAllByRole('option')).toHaveLength(1);
        expect(screen.getByRole('option', { name })).toBeVisible();
        expect(document.querySelector('[data-part="events-count"]')).toHaveTextContent('1 / 2');
    });

    it('says so when none does', () => {
        draw(HEARD);
        search('nowhere');

        expect(screen.queryByRole('option')).toBeNull();
        expect(screen.getByText('Nothing matches the search')).toBeVisible();
    });
});
