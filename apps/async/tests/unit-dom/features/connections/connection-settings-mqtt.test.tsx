import { MessagesProvider } from '@mandor/i18n';
import { createConnection, type Connection } from '@mandor/schema';
import { TooltipProvider } from '@mandor/ui';
import { allByPart, byPart } from '@mandor/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from 'zustand';

import { ConnectionSettingsDialog } from '../../../../src/renderer/features/connections/components/dialog/ConnectionSettingsDialog.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';
import { alpnOf } from '../../../../src/renderer/features/connections/lib/alpn-protocols.js';
import { writtenWill } from '../../../../src/renderer/features/connections/lib/written-will.js';
import { liveBrokerStore } from '../../../../src/renderer/features/connections/live-broker-store.js';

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
            scope={{ workspaceId: 'events' }}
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

function type(name: string, text: string): void {
    const field = screen.getByRole('textbox', { name });

    field.textContent = text;
    fireEvent.input(field);
}

beforeEach(() => {
    connectionsStore.getState().reset();
    liveBrokerStore.getState().reset();
    connectionsStore.getState().upsertConnection(
        createConnection({
            id: 'plant',
            name: 'Plant',
            transport: 'mqtt',
            url: 'mqtt://127.0.0.1:1883',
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

describe('the settings of a broker connection (MqttSettingsRows)', () => {
    it('offers the sections a broker has a use for', () => {
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
            'Conexión',
            'Auth del handshake',
            'Suscripciones',
            'Params',
            'Headers',
            'Reintento',
            'Scripts',
        ]);
    });

    it('says the certificate check reaches both of its TLS schemes', () => {
        expect(screen.getByText('Solo afecta a mqtts / wss.')).toBeVisible();
    });

    it('writes the session it keeps with the broker (MqttSessionRows)', () => {
        type('Client id', 'plant-1');
        type('Keepalive', '30');
        fireEvent.click(screen.getByRole('switch', { name: 'Clean start' }));

        expect(stored().mqtt).toEqual({
            cleanStart: false,
            clientId: 'plant-1',
            keepaliveSeconds: 30,
        });
    });

    it('says which client id the last connection went by when none is written', () => {
        act(() => {
            liveBrokerStore.getState().hear({
                connectionId: 'plant',
                environmentId: null,
                records: [
                    {
                        at: 1,
                        broker: {
                            clientId: 'auto-7',
                            keepaliveSeconds: 60,
                            kind: 'connected',
                            sessionPresent: false,
                        },
                        data: '',
                        direction: 'in',
                    },
                ],
            });
        });

        expect(screen.getByText(/La última conexión usó auto-7/u)).toBeVisible();
    });

    it('writes the ALPN names of one line (MqttAlpnRow, alpnOf)', () => {
        type('Protocolos ALPN', 'mqtt  x-amzn-mqtt-ca');

        expect(stored().mqtt?.alpn).toEqual(['mqtt', 'x-amzn-mqtt-ca']);
        expect(alpnOf('   ')).toBeUndefined();
    });

    it('keeps a last will only while it names a topic or a payload (MqttWillRows)', () => {
        type('Topic del last will', 'plant/down');

        expect(stored().mqtt?.will).toEqual({ payload: '', topic: 'plant/down' });

        type('Topic del last will', '');

        expect(stored().mqtt?.will).toBeUndefined();
        expect(writtenWill(undefined, { qos: 1 })).toBeUndefined();
    });

    it('says in headers and params that only a WebSocket line carries them (TransportNote)', () => {
        expect(allByPart('transport-note')).toHaveLength(0);

        fireEvent.click(screen.getByRole('option', { name: 'Headers' }));

        expect(byPart('transport-note').textContent).toBe('Solo se envían por ws y wss.');
    });
});
