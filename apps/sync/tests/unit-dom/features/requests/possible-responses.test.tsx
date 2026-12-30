import { exampleResource, itemResource } from '@mandor/collections';
import { leavesOf } from '@mandor/ipc';
import { parseCollectionItem, REQUEST_ITEM_KIND, type ResponseExample } from '@mandor/schema';
import { originName, registerSurface, shellStore } from '@mandor/shell';
import { tabOfTest } from '@mandor/ui/testing/view-memory';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { SendResponse } from '../../../../src/renderer/features/requests/components/response/SendResponse.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import type { SendEntry } from '../../../../src/renderer/features/requests/responses.slice.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpItemFrom } from '../../support/http-item.js';
import { httpResponseWith } from '../../support/http-response.js';

const ITEM = itemResource('Local', 'local', 'pedidos/crear');
const IDLE = 'Send the request';
const CREATED: ResponseExample = {
    body: '{"id":1}',
    contentType: 'application/json',
    name: 'Created',
    status: '201',
};
const DENIED: ResponseExample = {
    body: '{"message":"no"}',
    contentType: 'application/json',
    headers: [{ name: 'WWW-Authenticate', value: 'Bearer' }],
    name: 'Denied',
    schema: '{"type":"object"}',
    status: '401',
};

async function show(
    examples: readonly ResponseExample[],
    entry: SendEntry = { state: 'idle' },
): Promise<void> {
    requestsStore.getState().setRequest(
        ITEM,
        httpItemFrom(
            parseCollectionItem({
                examples,
                kind: REQUEST_ITEM_KIND,
                method: 'POST',
                name: 'crear',
                url: 'http://x/pedidos',
            }),
        ),
    );

    const { Tab } = tabOfTest();

    render(
        <Tab>
            <SendResponse entry={entry} onClear={vi.fn()} resource={ITEM} />
        </Tab>,
        { wrapper: AppProviders },
    );
    await act(() => Promise.resolve());
}

function openTabs() {
    return leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs);
}

async function press(name: string): Promise<void> {
    fireEvent.click(screen.getByRole('button', { name }));
    await act(() => Promise.resolve());
}

async function choose(name: RegExp): Promise<void> {
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Examples' }), { key: 'Enter' });
    fireEvent.keyDown(await screen.findByRole('option', { name }), { key: 'Enter' });
    await act(() => Promise.resolve());
}

beforeEach(() => {
    requestsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
    shellStore.getState().reset();
    vi.restoreAllMocks();
});

/**
 * `SendIdle` before a send, in its `UnansweredHalf` with the `HistoryIconButton`, and `PossibleResponses` with its `PossibleResponsePicker` and
 * `PossibleResponsePreview`, fed by `usePossibleResponses` and `open-possible-response`.
 */
describe('the response panel before a send', () => {
    it('offers to send, and the history in its corner, while nothing is documented', async () => {
        await show([]);

        expect(screen.getByRole('button', { name: IDLE })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Examples' })).toBeNull();

        const open = vi.fn();

        onTestFinished(registerSurface({ id: 'history', open }));
        await press('Open history');

        expect(open).toHaveBeenCalledOnce();
    });

    it('sends the request from its line', async () => {
        const send = vi.spyOn(syncBridge.request, 'send');

        await show([]);
        await press(IDLE);

        expect(send).toHaveBeenCalledOnce();
    });

    it('shows no example until its button is pressed, and goes back', async () => {
        await show([CREATED, DENIED]);

        expect(screen.getByRole('button', { name: IDLE })).toBeVisible();
        expect(screen.queryByRole('combobox')).toBeNull();

        await press('Examples');

        expect(screen.queryByRole('button', { name: IDLE })).toBeNull();
        expect(screen.getByRole('combobox', { name: 'Examples' })).toHaveTextContent('201 Created');

        await press('Back');

        expect(screen.getByRole('button', { name: IDLE })).toBeVisible();
    });

    it('changes the example in the same panel, with no tab opened', async () => {
        const open = vi.spyOn(shellStore.getState(), 'openTab');

        await show([CREATED, DENIED]);
        await press('Examples');

        expect(screen.queryByRole('tab', { name: 'Schema' })).toBeNull();

        await choose(/401 Denied/u);

        expect(screen.getByRole('combobox', { name: 'Examples' })).toHaveTextContent('401 Denied');
        expect(screen.getByRole('tab', { name: 'Schema' })).toBeVisible();
        expect(screen.getByRole('tab', { name: 'Headers' })).toHaveAttribute('data-filled');
        expect(screen.getByRole('tab', { name: 'Body' })).toHaveAttribute('data-filled');
        expect(open).not.toHaveBeenCalled();
    });

    it('opens one of the request in its own tab from the button', async () => {
        await show([CREATED, DENIED]);
        await press('Examples');
        await press('Open in a tab');

        const resource = exampleResource(originName(), 'local', 'pedidos/crear', 'Created');

        expect(openTabs().map((tab) => tab.resource)).toEqual([resource]);
    });

    it('draws only what came once a send brought an answer', async () => {
        await show([CREATED, DENIED], {
            response: httpResponseWith({ status: 500 }),
            state: 'done',
        });

        expect(screen.queryByRole('button', { name: 'Examples' })).toBeNull();
        expect(screen.getByText('500')).toBeVisible();
    });
});
