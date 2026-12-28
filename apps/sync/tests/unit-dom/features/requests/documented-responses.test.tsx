import { folderResource, itemResource } from '@mandor/collections';
import { envStore } from '@mandor/env';
import { success } from '@mandor/ipc';
import {
    parseCollectionItem,
    REQUEST_ITEM_KIND,
    type FolderChainLevel,
    type ResponseExample,
} from '@mandor/schema';
import { bridge, originName, sectionKey, shellStore } from '@mandor/shell';
import { tabOfTest } from '@mandor/ui/testing/view-memory';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDocumented } from '../../../../src/renderer/response/documented/documented-context.js';
import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { compareExample } from '../../../../src/renderer/features/requests/lib/compare/compare-example.js';
import { SendResponse } from '../../../../src/renderer/features/requests/components/response/SendResponse.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import type { SendEntry } from '../../../../src/renderer/features/requests/responses.slice.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpItemFrom } from '../../support/http-item.js';
import { httpResponseWith, textBody } from '../../support/http-response.js';

vi.mock('../../../../src/renderer/features/requests/lib/compare/compare-example.js', { spy: true });

const ITEM = itemResource('Local', 'local', 'pedidos/crear');
const CREATED: ResponseExample = {
    body: '{"id":1}',
    contentType: 'application/json',
    name: 'Creado',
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
const FILE = {
    examples: [CREATED],
    kind: REQUEST_ITEM_KIND,
    method: 'POST',
    name: 'crear',
    url: 'http://x/pedidos',
};

function chain(responses: ResponseExample[]): FolderChainLevel[] {
    return [
        {
            level: 'collection',
            name: 'Pedidos',
            place: { kind: 'folder', path: 'pedidos' },
            settings: { responses },
        },
    ];
}

function writes() {
    return vi.spyOn(bridge.collections, 'writeItem').mockResolvedValue(success({}));
}

async function show(
    responses: ResponseExample[] = [DENIED],
    entry: SendEntry = { state: 'idle' },
): Promise<(next: SendEntry) => Promise<void>> {
    vi.spyOn(bridge.collections, 'chain').mockResolvedValue(success(chain(responses)));
    vi.spyOn(bridge.collections, 'readItem').mockResolvedValue(success(FILE));
    vi.spyOn(syncBridge.request, 'hideSecrets').mockImplementation((response) =>
        Promise.resolve(success(response)),
    );

    // In a tab, as in the app: only the section in sight is mounted.
    const { Tab } = tabOfTest();
    const half = (drawn: SendEntry) => (
        <Tab>
            <SendResponse entry={drawn} onClear={vi.fn()} resource={ITEM} />
        </Tab>
    );
    const view = render(half(entry), { wrapper: AppProviders });

    await act(() => Promise.resolve());

    return async (next) => {
        view.rerender(half(next));
        await act(() => Promise.resolve());
    };
}

function answered(body = '{"error":"token"}'): SendEntry {
    return { response: httpResponseWith({ body: textBody(body), status: 401 }), state: 'done' };
}

/** The last of the name: the preview of an inherited one has a Body of its own. */
async function openTab(name: string | RegExp): Promise<void> {
    const tab = screen.getAllByRole('tab', { name }).at(-1);

    if (tab === undefined) {
        throw new Error('there is no section to open');
    }

    fireEvent.mouseDown(tab, { button: 0 });
    await act(() => Promise.resolve());
}

/** The last of the name: the command of a row has a link under the preview that says the same. */
async function press(name: string | RegExp): Promise<void> {
    const button = screen.getAllByRole('button', { name }).at(-1);

    if (button === undefined) {
        throw new Error('there is no button to press');
    }

    fireEvent.click(button);
    await act(() => Promise.resolve());
}

beforeEach(() => {
    requestsStore.getState().reset();
    envStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    requestsStore.getState().setRequest(ITEM, httpItemFrom(parseCollectionItem(FILE)));
    vi.mocked(compareExample).mockClear();
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
    shellStore.getState().reset();
    vi.restoreAllMocks();
});

/**
 * The list of what a request may get: `DocumentedView`, `DocumentedList`, `DocumentedResponseRow`
 * and `DocumentedPreview`, fed by `useDocumentedResponses` with the `documented-responses` it
 * returns, which writes through `set-response-aside` and `add-example`. The answer that came is
 * set against one of them by `compared-with`, drawn by `DocumentedComparisonView` under the
 * `LentBar`, and taken through `useWriteOwn` and `accept-inherited`.
 */
describe('the responses a request takes from above, on the request', () => {
    it('says the line of a send not made while no level hands one down', async () => {
        await show([]);

        expect(screen.queryByRole('option', { name: 'Creado' })).toBeNull();
    });

    it('lists its own first and then those of the level, read only under it', async () => {
        await show();

        expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
            '201Creado',
            '401Denied',
        ]);
        expect(screen.getByText('Comes from Pedidos')).toBeVisible();
        expect(screen.getByRole('tab', { name: /^Headers/u })).toHaveTextContent('1');
    });

    it('opens the level on the response in sight from its name', async () => {
        await show();
        await press('From Pedidos');

        const level = folderResource(originName(), 'local', 'pedidos');

        expect(shellStore.getState().sections[level]).toBe('responses');
        expect(shellStore.getState().sections[sectionKey(level, 'folder-response')]).toBe('Denied');
    });

    it('sets one aside and takes it back on the same row, at once', async () => {
        const write = writes();

        await show();
        await press('Does not apply here');

        expect(screen.getAllByRole('option')[1]).toHaveTextContent('Does not apply here');
        expect(requestsStore.getState().requests[ITEM]?.notInheritedResponses).toEqual(['401']);
        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({
            notInheritedResponses: ['401'],
        });

        await press('Apply it again');

        expect(screen.getAllByRole('option')[1]).not.toHaveTextContent('Does not apply here');
        expect(requestsStore.getState().requests[ITEM]?.notInheritedResponses).toBeUndefined();
    });

    it('offers to rewrite none that was set aside until it is taken back', async () => {
        writes();

        await show();
        await press('Does not apply here');

        expect(screen.queryByRole('button', { name: 'Change it only here' })).toBeNull();
    });

    it('names rewriting one here the same on its row and under it', async () => {
        await show();

        expect(screen.getAllByRole('button', { name: 'Change it only here' })).toHaveLength(2);
    });

    it('says a command of a row once', async () => {
        await show();

        fireEvent.focus(screen.getByRole('button', { name: 'Does not apply here' }));

        expect(await screen.findAllByRole('tooltip')).toHaveLength(1);
    });

    it('says of an inherited header what it is and the shape asked of it', async () => {
        await show([
            {
                ...DENIED,
                headers: [
                    {
                        description: 'How to sign in',
                        name: 'WWW-Authenticate',
                        schema: '{"type":"string"}',
                        value: 'Bearer',
                    },
                ],
            },
        ]);
        await openTab(/^Headers/u);

        expect(screen.getByRole('columnheader', { name: 'Description' })).toBeVisible();
        expect(screen.getByRole('columnheader', { name: 'Schema' })).toBeVisible();
        expect(screen.getByRole('table')).toHaveTextContent('How to sign in');
        expect(screen.getByRole('table')).toHaveTextContent('{"type":"string"}');
    });

    it('keeps to name and value for headers that say nothing more', async () => {
        await show();
        await openTab(/^Headers/u);

        expect(screen.queryByRole('columnheader', { name: 'Description' })).toBeNull();
        expect(screen.queryByRole('columnheader', { name: 'Schema' })).toBeNull();
    });

    it('writes one of its own from an inherited one, which then stands in its place', async () => {
        const write = writes();

        await show();
        await press('Change it only here');

        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({
            examples: [CREATED, DENIED],
        });
        expect(requestsStore.getState().requests[ITEM]?.examples).toHaveLength(2);
        expect(screen.queryByText('Comes from Pedidos')).toBeNull();
    });

    /** Accepting an inherited one never touches the level: it writes one of the request. */
    it('compares what came with an inherited one and accepts it as its own', async () => {
        const write = writes();
        const level = vi.spyOn(bridge.collections, 'writeSettings');

        await show([DENIED], answered());
        await openTab('Expected');

        expect(screen.getByRole('tab', { name: 'Differences' })).toHaveAttribute(
            'aria-selected',
            'true',
        );

        await press('Accept received');

        expect(write.mock.calls.at(-1)?.[0].fields).toMatchObject({
            examples: [CREATED, { body: '{"error":"token"}', name: 'Denied', status: '401' }],
        });
        expect(level).not.toHaveBeenCalled();
    });

    it('reads the answer only while the differences are in sight', async () => {
        const repaint = await show([DENIED], answered());

        expect(compareExample).not.toHaveBeenCalled();

        await openTab('Expected');

        expect(compareExample).toHaveBeenCalledTimes(1);

        await openTab(/^Body/u);
        vi.mocked(compareExample).mockClear();
        await repaint(answered('{"error":"other"}'));

        expect(compareExample).not.toHaveBeenCalled();
    });

    it('sets an answer against a response once, however often it is painted', async () => {
        const entry = answered();
        const repaint = await show([DENIED], entry);

        await openTab('Expected');
        await openTab(/^Body/u);
        await openTab('Differences');
        await repaint(entry);

        expect(compareExample).toHaveBeenCalledTimes(1);
    });

    it('refuses to draw a part of it on its own', () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        function Alone() {
            useDocumented();

            return null;
        }

        expect(() => render(<Alone />)).toThrow(/inside DocumentedView/u);
    });
});
