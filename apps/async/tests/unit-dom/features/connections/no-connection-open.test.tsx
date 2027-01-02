import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { NoConnectionOpen } from '../../../../src/renderer/features/connections/components/panel/NoConnectionOpen.js';
import * as starting from '../../../../src/renderer/features/connections/hooks/useStartConnection.js';
import { TRANSPORT_ICONS } from '../../../../src/renderer/features/connections/lib/transport-icons.js';

import { AppProviders } from '../../support/app-providers.js';

describe('a group of Mandor Realtime with no tab in it', () => {
    it('offers a new connection of each transport, and then what finds one', () => {
        render(
            <NoConnectionOpen>
                <button type="button">Import</button>
            </NoConnectionOpen>,
            { wrapper: AppProviders },
        );

        expect(screen.getByRole('group', { name: 'Select or create a connection' })).toBeVisible();
        expect(screen.getAllByRole('button').map((action) => action.textContent)).toEqual([
            'WebSocket',
            'Socket.IO',
            'GraphQL',
            'Server-Sent Events',
            'MQTT',
            'STOMP',
            'gRPC',
            'Import',
            'Search workspaceCtrlShiftF',
            'Search commandsCtrlShiftP',
        ]);
        expect(Object.keys(TRANSPORT_ICONS)).toHaveLength(7);
    });

    it('starts the connection of the line that was pressed', () => {
        const start = vi.fn();

        vi.spyOn(starting, 'useStartConnection').mockReturnValue(start);
        render(<NoConnectionOpen />, { wrapper: AppProviders });
        fireEvent.click(screen.getByRole('button', { name: 'Socket.IO' }));

        expect(start).toHaveBeenCalledExactlyOnceWith('socketio');
    });
});
