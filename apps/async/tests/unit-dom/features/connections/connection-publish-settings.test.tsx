import { EditorRailButton } from '@mandor/ui';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ConnectionPublishSettings } from '../../../../src/renderer/features/connections/components/strip/ConnectionPublishSettings.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { AppProviders } from '../../support/app-providers.js';

afterEach(() => {
    cleanup();
    connectionsStore.getState().reset();
});

describe('the settings of the message being composed', () => {
    it('stand beside the rail the send leads, and read the version of the connection', () => {
        connectionsStore.getState().setConnections([
            {
                id: 'alpha',
                name: 'alpha',
                transport: 'mqtt',
                url: 'mqtt://broker',
                headers: [],
                environmentId: null,
                mqtt: { version: '3.1.1' },
            },
        ]);

        render(
            <ConnectionPublishSettings
                connectionId="alpha"
                environment={undefined}
                onChange={vi.fn()}
                onVariablesChange={vi.fn()}
                publish={undefined}
                transport="mqtt"
            >
                <EditorRailButton icon="send" label="Send" onClick={vi.fn()} />
            </ConnectionPublishSettings>,
            { wrapper: AppProviders },
        );

        expect(screen.getByRole('toolbar')).toContainElement(
            screen.getByRole('button', { name: 'Send' }),
        );
        expect(screen.getByText(/MQTT 3\.1\.1/u)).toBeInTheDocument();
    });

    it('hold the headers of a STOMP message in their own table (StompHeaders)', () => {
        render(
            <ConnectionPublishSettings
                connectionId="alpha"
                environment={undefined}
                onChange={vi.fn()}
                onVariablesChange={vi.fn()}
                publish={{
                    headers: [{ enabled: true, key: 'persistent', value: 'true' }],
                }}
                transport="stomp"
            >
                <EditorRailButton icon="send" label="Send" onClick={vi.fn()} />
            </ConnectionPublishSettings>,
            { wrapper: AppProviders },
        );

        expect(screen.getByRole('table', { name: 'Headers' })).toHaveTextContent('persistent');
    });
});
