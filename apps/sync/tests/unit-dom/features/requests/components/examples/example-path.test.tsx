import { exampleResource } from '@mandor/collections';
import { success } from '@mandor/ipc';
import { shellStore, TabProvider } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../../../src/renderer/app/sync-bridge.js';
import { ExamplePanel } from '../../../../../../src/renderer/features/requests/components/examples/ExamplePanel.js';
import { requestsStore } from '../../../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../../../support/app-providers.js';
import { httpResponseWith, textBody } from '../../../../support/http-response.js';

const RESOURCE = exampleResource('Local', 'local', 'ver-pedido', 'Otro');

const FILE = {
    examples: [
        {
            body: '{}',
            contentType: 'application/json',
            name: 'Otro',
            request: { pathParams: [{ key: 'id', value: '2' }] },
            status: '200',
        },
    ],
    kind: 'request',
    method: 'GET',
    name: 'ver pedido',
    pathParams: [{ key: 'id', value: '1' }],
    url: '{{baseUrl}}/pedidos/:id',
};

function valueOfPath(): HTMLElement {
    const table = screen.getByRole('table', { name: 'Path' });

    return within(table).getByRole('textbox', { name: 'Value' });
}

async function drawn(): Promise<void> {
    render(
        <TabProvider value={{ resource: RESOURCE, tabId: RESOURCE }}>
            <ExamplePanel />
        </TabProvider>,
        { wrapper: AppProviders },
    );
    await screen.findByRole('table', { name: 'Path' });
}

describe('the path params of an example', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        requestsStore.getState().reset();
        shellStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
        vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(success(FILE));
    });

    afterEach(() => {
        cleanup();
        requestsStore.getState().reset();
        shellStore.getState().reset();
    });

    it('shows its own value under the url it takes from its request', async () => {
        await drawn();

        const url = screen.getByRole('textbox', { name: 'URL' });

        expect(url.querySelector('[data-path-param="id"]')).toHaveAttribute(
            'data-tone',
            'resolved',
        );
        expect(valueOfPath()).toHaveTextContent('2');
    });

    it('sends the value written in its Path table', async () => {
        const send = vi
            .spyOn(syncBridge.request, 'send')
            .mockResolvedValue(success(httpResponseWith({ body: textBody('{}'), status: 200 })));

        await drawn();
        fireEvent.input(valueOfPath(), { target: { textContent: '3' } });
        fireEvent.keyDown(screen.getByRole('group', { name: 'Example' }), {
            ctrlKey: true,
            key: 'Enter',
        });

        await waitFor(() => {
            expect(send).toHaveBeenCalledOnce();
        });

        expect(JSON.stringify(send.mock.calls[0]?.[0])).toContain('"key":"id","value":"3"');
    });
});
