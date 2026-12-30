import { envStore } from '@mandor/env';
import { failure, success } from '@mandor/ipc';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { HistoryDetail } from '../../../../src/renderer/features/history/components/detail/HistoryDetail.js';
import { HistoryAnswer } from '../../../../src/renderer/features/history/components/detail/HistoryAnswer.js';
import { HistoryEntryView } from '../../../../src/renderer/features/history/components/detail/HistoryEntryView.js';
import { HistoryRequestCard } from '../../../../src/renderer/features/history/components/detail/HistoryRequestCard.js';
import { HistoryResponseCard } from '../../../../src/renderer/features/history/components/detail/HistoryResponseCard.js';
import { HistorySendHeader } from '../../../../src/renderer/features/history/components/detail/HistorySendHeader.js';
import { HistorySides } from '../../../../src/renderer/features/history/components/detail/HistorySides.js';
import { historyStore } from '../../../../src/renderer/features/history/history-store.js';
import { AppProviders } from '../../support/app-providers.js';
import { entryOf, failedEntryOf, ID_A } from '../../support/history-fixture.js';

const WS = 'demo';
const RESOURCE = 'mandor://local/demo/history/all';

beforeEach(() => {
    vi.restoreAllMocks();
    historyStore.getState().reset();
});

afterEach(() => {
    cleanup();
    historyStore.getState().reset();
    envStore.getState().reset();
});

describe('the detail of the history', () => {
    it('asks for a pick while no send is open', () => {
        render(<HistoryDetail resource={RESOURCE} workspaceId={WS} />, { wrapper: AppProviders });

        expect(screen.getByText('No send selected')).toBeVisible();
    });

    it('draws the open send once it is read, with the views of a response', async () => {
        vi.spyOn(syncBridge.history, 'read').mockResolvedValue(success(entryOf(ID_A)));
        historyStore.getState().setOpen(WS, ID_A);

        render(<HistoryDetail resource={RESOURCE} workspaceId={WS} />, { wrapper: AppProviders });

        expect(await screen.findByRole('region', { name: 'Sent request' })).toBeVisible();
        expect(screen.getByRole('region', { name: 'Received response' })).toBeVisible();
        expect(screen.getByText('200')).toBeVisible();
    });

    it('holds the shape of the send until it is read (HistoryEntrySkeleton)', () => {
        vi.spyOn(syncBridge.history, 'read').mockReturnValue(new Promise(() => undefined));
        historyStore.getState().setOpen(WS, ID_A);
        render(<HistoryDetail resource={RESOURCE} workspaceId={WS} />, { wrapper: AppProviders });

        expect(screen.getAllByRole('status')).toHaveLength(1);
    });

    it('says the send is gone, in the detail and as a notice, when it cannot be read', async () => {
        vi.spyOn(syncBridge.history, 'read').mockResolvedValue(failure('fs-read', 'gone'));
        historyStore.getState().setOpen(WS, ID_A);

        render(<HistoryDetail resource={RESOURCE} workspaceId={WS} />, { wrapper: AppProviders });

        expect(await screen.findByText('Send not found')).toBeVisible();
        expect(await screen.findByText('Mandor could not read the requested file.')).toBeVisible();
    });
});

describe('one send in full', () => {
    function draw(entry = entryOf(ID_A)): void {
        render(<HistoryEntryView entry={entry} resource={RESOURCE} />, { wrapper: AppProviders });
    }

    function region(name: string) {
        return within(screen.getByRole('region', { name }));
    }

    it('names the request as it left and how it ended', () => {
        draw();

        expect(region('The send').getByText('GET')).toBeVisible();
        expect(region('The send').getByText('http://localhost/orders')).toBeVisible();
        expect(region('The send').getByText('200')).toBeVisible();
    });

    it('names the environment while the workspace still has it', () => {
        envStore.setState({
            environments: [{ id: 'local', name: 'Local', variables: [] }],
            readWorkspaceId: 'demo',
        });
        draw(entryOf(ID_A, { environmentId: 'local' }));

        expect(screen.getByText('Environment Local')).toBeVisible();
    });

    it('says nothing of an environment that is gone', () => {
        draw(entryOf(ID_A, { environmentId: 'gone' }));

        expect(screen.queryByText(/Environment/u)).toBeNull();
    });

    it('lays the request beside the response, each in its own card', () => {
        draw();

        expect(
            region('Sent request')
                .getAllByRole('tab')
                .map((tab) => tab.textContent),
        ).toEqual(['Params', 'Headers', 'Body']);
        expect(
            region('Received response')
                .getAllByRole('tab')
                .map((tab) => tab.textContent),
        ).toEqual(['Body', 'Cookies', 'Headers']);
        expect(
            screen.getByRole('separator', { name: 'Resize request and response' }),
        ).toBeVisible();
    });

    it('marks the sections that hold something with a dot and never a count', () => {
        draw();

        const tabs = region('Received response').getAllByRole('tab');

        expect(tabs.map((tab) => tab.hasAttribute('data-count'))).toEqual([false, false, false]);
        expect(tabs[0]?.querySelector('[data-part="tabs-filled"]')).not.toBeNull();
        expect(tabs[1]?.querySelector('[data-part="tabs-filled"]')).toBeNull();
    });

    it('offers the sections of a GraphQL send instead', () => {
        const { request } = entryOf(ID_A);

        draw(entryOf(ID_A, { request: { ...request, graphql: {} } }));

        expect(region('Sent request').getByRole('tab', { name: 'Variables' })).toBeVisible();
    });

    it('says why a send got no answer, in the words of its error, with no sections under it', () => {
        draw(failedEntryOf(ID_A));

        const answer = region('Received response');

        expect(
            answer.getByText('The request timed out before the full response arrived.'),
        ).toBeVisible();
        expect(answer.getByText('timed out')).toBeVisible();
        expect(answer.queryByRole('tab')).toBeNull();
        expect(region('The send').getByText('Error')).toBeVisible();
    });

    it('draws what arrived of a response under why the send failed', () => {
        const answered = entryOf(ID_A);
        const { outcome } = answered;
        const response = outcome.kind === 'response' ? outcome.response : undefined;

        draw({
            ...answered,
            outcome: { kind: 'failure', code: 'request-closed', message: 'cut', response },
        });

        expect(document.querySelector('[data-part="history-entry-failure"]')).not.toBeNull();
        expect(region('Received response').getAllByRole('tab')).toHaveLength(3);
    });

    it('says a send had no url once, with nothing repeated under it', () => {
        draw(failedEntryOf(ID_A, 'request-no-url'));

        expect(screen.getByText('Enter the request URL.')).toBeVisible();
        expect(screen.queryByText('timed out')).toBeNull();
    });

    it('reads a code of a later version as the unknown error instead of breaking', () => {
        draw(failedEntryOf(ID_A, 'request-from-the-future'));

        expect(document.querySelector('[data-part="history-entry-failure"]')).not.toBeNull();
    });
});

describe('the pieces of one send', () => {
    it('draw the header, the two sides and each card on their own', () => {
        const entry = entryOf(ID_A);

        render(
            <>
                <HistorySendHeader entry={entry} />
                <HistorySides entry={entry} resource={RESOURCE} />
                <HistoryRequestCard request={entry.request} resource="one" />
                <HistoryResponseCard outcome={entry.outcome} resource="two" />
                <HistoryAnswer resource="three" response={undefined} />
            </>,
            { wrapper: AppProviders },
        );

        expect(screen.getAllByRole('region', { name: 'Sent request' })).toHaveLength(2);
        expect(screen.getAllByRole('region', { name: 'Received response' })).toHaveLength(2);
    });
});
