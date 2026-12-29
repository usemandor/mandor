import { askArrival, originName } from '@mandor/shell';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { connectionResource } from '../../../../../../src/renderer/features/connections/lib/connection-resource.js';
import { AskedSettingsDialog } from '../../../../../../src/renderer/features/connections/components/dialog/AskedSettingsDialog.js';
import { connectionsStore } from '../../../../../../src/renderer/features/connections/connections-store.js';
import { settingsSectionOf } from '../../../../../../src/renderer/features/connections/lib/asked-settings.js';
import { AppProviders } from '../../../../support/app-providers.js';
import { fakeConnection } from '../../support/fake-connections.js';

afterEach(() => {
    cleanup();
    // Any act of the person drops what was asked for.
    fireEvent.pointerDown(window);
    connectionsStore.setState({ askedSettings: undefined, connections: [] });
});

describe('the settings asked for from outside the list', () => {
    it('open on the section asked for, and closing them forgets the ask', () => {
        connectionsStore.setState({ connections: [fakeConnection('c1', 'Gateway')] });
        render(<AskedSettingsDialog />, { wrapper: AppProviders });

        expect(screen.queryByRole('dialog')).toBeNull();

        act(() => {
            connectionsStore
                .getState()
                .askSettings({ connectionId: 'c1', section: 'headers', workspaceId: 'events' });
        });

        expect(screen.getByRole('option', { name: 'Headers', selected: true })).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        expect(connectionsStore.getState().askedSettings).toBeUndefined();
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('open with the focus in the schema of the header asked for', async () => {
        const connection = {
            ...fakeConnection('c1', 'Gateway'),
            headers: [{ key: 'X-Order', value: '', enabled: true, schema: '{"$ref":"Order"}' }],
        };

        connectionsStore.setState({ connections: [connection] });
        render(<AskedSettingsDialog />, { wrapper: AppProviders });

        act(() => {
            connectionsStore
                .getState()
                .askSettings({ connectionId: 'c1', section: 'headers', workspaceId: 'events' });
            askArrival({
                resource: connectionResource(originName(), 'events', 'c1'),
                part: 'headers',
                name: 'Order',
                row: 'X-Order',
            });
        });

        await waitFor(() => {
            expect(document.activeElement?.textContent).toContain('Order');
        });
        expect(window.getSelection()?.toString()).toBe('Order');
    });

    it('are only the sections that write a call', () => {
        expect(settingsSectionOf('params')).toBe('params');
        expect(settingsSectionOf('schema')).toBeUndefined();
        expect(settingsSectionOf(undefined)).toBeUndefined();
    });
});
