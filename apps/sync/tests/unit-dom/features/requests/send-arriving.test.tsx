import { itemResource } from '@mandor/collections';
import { tabOfTest } from '@mandor/ui/testing/view-memory';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SendArriving } from '../../../../src/renderer/features/requests/components/response/SendArriving.js';
import { SendResponse } from '../../../../src/renderer/features/requests/components/response/SendResponse.js';
import { liveStore } from '../../../../src/renderer/features/requests/lib/live-store.js';
import type { SendEntry } from '../../../../src/renderer/features/requests/responses.slice.js';
import { AnswerCard } from '../../../../src/renderer/response/AnswerCard.js';
import { AppProviders } from '../../support/app-providers.js';
import { textBody } from '../../support/http-response.js';
import { EVENTS_HEAD, hearEvents, hearHead, SEND_ID } from '../../support/live-send.js';

const RESOURCE = itemResource('Local', 'local', 'eventos');
const SENDING = { sendId: SEND_ID, state: 'sending' } as const;

beforeEach(() => {
    liveStore.getState().expect(SEND_ID);
});

afterEach(() => {
    cleanup();
    liveStore.getState().reset();
});

describe('a send on its way (SendArriving)', () => {
    it('waits with the way to the history, and becomes the panel of an answer in place', () => {
        render(<SendArriving entry={SENDING} resource={RESOURCE} />, { wrapper: AppProviders });

        expect(screen.getByText('Sending')).toBeVisible();
        expect(screen.queryByRole('tablist')).toBeNull();
        expect(screen.getByRole('button', { name: 'Open history' })).toBeVisible();

        act(() => {
            hearHead();
        });

        expect(screen.getByRole('tablist')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Open history' })).toBeVisible();
        expect(screen.queryByText('Sending')).toBeNull();
    });

    it('goes on waiting while it is another send that is heard', () => {
        const other = '5b1f0b8e-1111-4222-8333-944455556666';

        liveStore.getState().expect(other);
        render(<SendArriving entry={SENDING} resource={RESOURCE} />, { wrapper: AppProviders });
        act(() => {
            hearHead(other);
        });

        expect(screen.queryByRole('tablist')).toBeNull();
    });

    /** The half is drawn by another component once the answer is in: what was open stays open. */
    it('keeps the open event open when the answer finishes', () => {
        const tab = tabOfTest();
        const done: SendEntry = {
            response: { ...EVENTS_HEAD, body: textBody('data: one\n\ndata: two\n\n') },
            sendId: SEND_ID,
            state: 'done',
        };
        const answer = (entry: SendEntry) => (
            <tab.Tab>
                <AnswerCard answer={SEND_ID} label="Response">
                    <SendResponse entry={entry} onClear={() => undefined} resource={RESOURCE} />
                </AnswerCard>
            </tab.Tab>
        );
        const { rerender } = render(answer(SENDING), { wrapper: AppProviders });

        act(() => {
            hearHead();
            hearEvents(['one', 'two']);
        });
        fireEvent.click(screen.getByRole('option', { name: 'two' }));
        rerender(answer(done));

        expect(screen.getByRole('option', { name: 'two' })).toHaveAttribute(
            'aria-selected',
            'true',
        );
        expect(screen.getByRole('region', { name: 'Event' })).toBeVisible();
        expect(screen.getByText('The server finished')).toBeVisible();
    });
});
