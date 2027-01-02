import { allByPart, byPart } from '@mandor/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ConnectionMessage } from '../../../src/renderer/activity/activity-entry.js';
import { ConnectionMessageRow } from '../../../src/renderer/activity/components/row/ConnectionMessageRow.js';
import { AppProviders } from '../support/app-providers.js';
import { messageEntryOf } from '../support/activity-entries.js';

function draw(record: Partial<ConnectionMessage> = {}): void {
    render(
        <AppProviders>
            <ConnectionMessageRow entry={messageEntryOf(record)} />
        </AppProviders>,
    );
}

function preview(): HTMLElement {
    return byPart('activity-preview');
}

describe('one message of the timeline', () => {
    it('marks which way it went, by shape, colour and words', () => {
        draw();

        const mark = screen.getByRole('img', { name: 'Received' });

        expect(mark).toHaveAttribute('data-tone', 'inbound');
        expect(byPart('activity-row')).toHaveAttribute('data-direction', 'in');
    });

    it('marks what was sent in another tone', () => {
        draw({ direction: 'out' });

        expect(screen.getByRole('img', { name: 'Sent' })).toHaveAttribute('data-tone', 'outbound');
    });

    /** A payload of two lines must never stretch the row: the row is one line, always. */
    it('reads as its payload on a single line, however many it has', () => {
        draw({ data: 'first line\nsecond line', event: 'chat:message' });

        expect(preview()).toHaveClass('truncate', 'text-text-primary');
        expect(preview().textContent).toBe('first line second line');
        expect(screen.queryByText('chat:message')).toBeNull();
    });

    it('says the name the server gave before the payload, where the row is told to', () => {
        draw({ data: 'tick', event: 'price', namedInRow: true });

        expect(preview().textContent).toBe('pricetick');
        expect(byPart('activity-event-name')).toHaveClass('text-text-secondary');
    });

    it('says no name for an event the server did not name', () => {
        draw({ data: 'tick', namedInRow: true });

        expect(preview().textContent).toBe('tick');
        expect(allByPart('activity-event-name')).toHaveLength(0);
    });

    /** The id a stream gave is not in the row: its mark and its detail say it. */
    it('says on its mark the id the server gave the event', () => {
        draw({ data: 'tick', event: 'price', eventId: '42' });

        expect(screen.getByRole('img', { name: 'Received · price · id 42' })).toBeVisible();
    });

    it('reads as its event, aside, when it carried nothing to show', () => {
        draw({ args: 0, data: '', event: 'ping' });

        expect(preview()).toHaveTextContent('ping');
        expect(preview()).toHaveClass('text-text-secondary');
        expect(screen.getByRole('img', { name: 'Received · ping · no data' })).toBeVisible();
    });

    it('reads an operation nobody named as anonymous when there is nothing else to show', () => {
        draw({ data: '', graphql: { message: 'complete', operationId: 'op-1' } });

        expect(preview()).toHaveTextContent('Anonymous operation');
    });

    /** What the line has no room for is said by its mark, so nothing of the frame is lost. */
    it('says on its mark the item, the event, the arguments and that it came after the stop', () => {
        draw({ args: 2, event: 'order', late: true, origin: 'New order' });

        expect(
            screen.getByRole('img', {
                name: 'Received · New order · order · Arguments: 2 · after stop',
            }),
        ).toBeVisible();
    });

    it('says an item and an event of the same name once', () => {
        draw({ direction: 'out', event: 'order', origin: 'order' });

        expect(screen.getByRole('img', { name: 'Sent · order' })).toBeVisible();
    });

    it('carries its weight and its moment in their columns', () => {
        draw({ data: 'x'.repeat(1500) });

        expect(screen.getByText('1.5 kB')).toBeInTheDocument();
        expect(screen.getByRole('time')).toBeInTheDocument();
    });

    /** The base64 the frame travelled in is not what arrived: the row shows the bytes. */
    it('previews a frame that never was text as the bytes it opens with', () => {
        draw({ binary: true, data: 'AAEC/w==' });

        expect(preview()).toHaveTextContent('00 01 02 FF');
    });

    /** An answer is no success of its own: it wears the colour of what was sent. */
    it('marks an answer to something sent as one, with how long it took and that it was late', () => {
        draw({ elapsedMs: 5400, event: 'order', lateReply: true, replyTo: 'ack-1' });

        const mark = screen.getByRole('img', { name: 'Reply to order · 5.4 s · late' });

        expect(mark).toHaveAttribute('data-tone', 'outbound');
        expect(byPart('activity-row')).toHaveAttribute('data-reply', 'true');
    });

    it('takes the wait that ran out as a failure, with how long it waited and no weight', () => {
        draw({ data: '', elapsedMs: 5004, event: 'order', replyTo: 'ack-1', timedOut: true });

        expect(screen.getByRole('img', { name: 'No reply · order' })).toHaveAttribute(
            'data-tone',
            'failed',
        );
        expect(screen.getByText('No reply after 5 s')).toBeVisible();
        expect(screen.queryByText('0 B')).toBeNull();
    });

    it('warns after the text of a frame that did not meet its schema', () => {
        draw({ direction: 'out', schemaUnmet: true });

        const warning = screen.getByRole('img', { name: 'Does not match its schema' });

        expect(warning).toHaveAttribute('data-part', 'activity-schema-unmet');
        expect(
            preview().compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).not.toBe(0);
        expect(allByPart('activity-schema-unmet')).toHaveLength(1);
    });
});
