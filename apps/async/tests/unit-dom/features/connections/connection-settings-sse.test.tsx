import { MessagesProvider } from '@mandor/i18n';
import { createConnection, type Connection } from '@mandor/schema';
import { TooltipProvider } from '@mandor/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from 'zustand';

import { ConnectionSettingsDialog } from '../../../../src/renderer/features/connections/components/dialog/ConnectionSettingsDialog.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';

const SCOPE = { workspaceId: 'events' };

function Holder(): ReactNode {
    const connection = useStore(connectionsStore, (state) => state.connections[0]);

    if (connection === undefined) {
        return null;
    }

    return (
        <ConnectionSettingsDialog
            closeLabel="Cerrar"
            connection={connection}
            onOpenChange={() => undefined}
            open
            scope={SCOPE}
        />
    );
}

function stored(): Connection {
    const connection = connectionsStore.getState().connections[0];

    if (connection === undefined) {
        throw new Error('the store holds no connection');
    }

    return connection;
}

beforeEach(() => {
    connectionsStore.getState().reset();
    connectionsStore.getState().upsertConnection(
        createConnection({
            id: 'news',
            name: 'News',
            transport: 'sse',
            url: 'https://example.test/events',
        }),
    );
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <Holder />
            </TooltipProvider>
        </MessagesProvider>,
    );
});

describe('the settings of an event stream (SseSettingsRows)', () => {
    it('offers the sections a stream has a use for', () => {
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
            'Conexión',
            'Auth',
            'Params',
            'Headers',
            'Reintento',
            'Keepalive',
            'Scripts',
        ]);
    });

    it('caps one event and checks the certificate (VerifyCertificateRow)', () => {
        const size = screen.getByRole('textbox', { name: 'Tamaño máximo de un evento' });

        expect(screen.getByText('Solo afecta a https.')).toBeVisible();

        size.textContent = '64';
        fireEvent.input(size);
        fireEvent.click(
            screen.getByRole('switch', { name: 'Verificar el certificado del servidor' }),
        );

        expect(stored().sse).toEqual({ maximumMessageSizeKiB: 64, verifyCertificate: false });
        expect(stored().websocket).toBeUndefined();
    });

    it('probes a quiet line, with an interval and no answer to wait for', () => {
        fireEvent.click(screen.getByRole('option', { name: 'Keepalive' }));
        const probe = screen.getByRole('switch', {
            name: 'Comprobar la conexión mientras no llega nada',
        });

        if (probe.getAttribute('aria-checked') !== 'true') {
            fireEvent.click(probe);
        }

        expect(screen.getByRole('textbox', { name: 'Intervalo' })).toBeVisible();
        expect(screen.queryByRole('textbox', { name: /pong/iu })).toBeNull();
    });
});
