import { ItemProvider, itemResource } from '@mandor/collections';
import { envStore } from '@mandor/env';
import { success } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RequestPanel } from '../../../../src/renderer/features/requests/components/panel/RequestPanel.js';
import { requestsStore } from '../../../../src/renderer/features/requests/index.js';
import { AppProviders } from '../../support/app-providers.js';

const RESOURCE = itemResource('Local', 'local', 'crear-pedido');

function write(field: HTMLElement, text: string): void {
    fireEvent.input(field, { target: { textContent: text } });
}

function valueOfPath(): HTMLElement {
    const table = screen.getByRole('table', { name: 'Path' });

    return within(table).getByRole('textbox', { name: 'Value' });
}

// The two tables are RequestParams, drawn by the panel.
describe('the path parameters of the panel of a request', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        shellStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
        envStore.getState().reset();
        requestsStore.getState().reset();
        vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(
            success({ kind: 'request', method: 'GET', name: 'pet', url: 'http://a.test/pets' }),
        );
    });

    afterEach(() => {
        cleanup();
        envStore.getState().reset();
        requestsStore.getState().reset();
        shellStore.getState().reset();
    });

    it('brings a row for a `:name` typed in the url, and its value back after a removal', async () => {
        render(
            <ItemProvider value={{ resource: RESOURCE, saved: undefined }}>
                <RequestPanel />
            </ItemProvider>,
            { wrapper: AppProviders },
        );
        const url = await screen.findByRole('textbox', { name: 'URL' });

        write(url, 'http://a.test/pets/:id');
        write(valueOfPath(), '7');
        write(url, 'http://a.test/pets');

        expect(screen.queryByRole('table', { name: 'Path' })).toBeNull();

        write(url, 'http://a.test/pets/:petId');

        expect(screen.getByRole('table', { name: 'Path' })).toHaveTextContent('petId');
        expect(valueOfPath()).toHaveTextContent('7');
    });
});

describe('a path param opened in the url', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        shellStore.getState().reset();
        shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
        shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
        envStore.getState().reset();
        requestsStore.getState().reset();
        vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(
            success({ kind: 'request', method: 'GET', name: 'pet', url: 'http://a.test/:id' }),
        );
    });

    afterEach(() => {
        cleanup();
        envStore.getState().reset();
        requestsStore.getState().reset();
        shellStore.getState().reset();
    });

    it('writes its value into the row of the Path table', async () => {
        render(
            <ItemProvider value={{ resource: RESOURCE, saved: undefined }}>
                <RequestPanel />
            </ItemProvider>,
            { wrapper: AppProviders },
        );
        const url = await screen.findByRole('textbox', { name: 'URL' });
        const token = url.querySelector('[data-path-param="id"]');

        if (token === null) {
            throw new Error('the path param is not painted');
        }

        fireEvent.pointerOver(token);
        const dialog = await screen.findByRole('dialog', { name: 'Path id' });

        write(within(dialog).getByRole('textbox', { name: 'Path value' }), '7');

        expect(valueOfPath()).toHaveTextContent('7');
    });
});
