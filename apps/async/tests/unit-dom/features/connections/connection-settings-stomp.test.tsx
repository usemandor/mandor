import { MessagesProvider } from '@mandor/i18n';
import { createConnection, type Connection } from '@mandor/schema';
import { TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { useStore } from 'zustand';

import { ConnectionSettingsDialog } from '../../../../src/renderer/features/connections/components/dialog/ConnectionSettingsDialog.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/connections-store.js';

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

function stored(): Connection | undefined {
    return connectionsStore.getState().connections[0];
}

function type(name: string, text: string): void {
    const field = screen.getByRole('textbox', { name });

    field.textContent = text;
    fireEvent.input(field);
}

function choose(name: string, option: string): void {
    fireEvent.keyDown(screen.getByRole('combobox', { name }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('option', { name: option }));
}

beforeEach(() => {
    connectionsStore.getState().reset();
    connectionsStore.getState().upsertConnection({
        ...createConnection({
            id: 'queue',
            name: 'Queue',
            transport: 'stomp',
            url: 'stomp://127.0.0.1:61613',
        }),
        subscriptions: [{ destination: '/queue/a', enabled: true }],
    });
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider>
                <Holder />
            </TooltipProvider>
        </MessagesProvider>,
    );
});

describe('the settings of a STOMP connection (StompSettingsRows, SubscriptionHeaders)', () => {
    it('asks for a version and a virtual host, and writes the beats', () => {
        choose('Versión del protocolo', 'STOMP 1.1');
        type('Virtual host', '/ventas');
        type('Heartbeat de salida', '5000');

        expect(stored()?.stomp).toEqual({
            heartbeatOutMs: 5000,
            host: '/ventas',
            version: '1.1',
        });
    });

    it('takes the headers a person adds to the CONNECT (StompHeadersSection)', () => {
        fireEvent.click(screen.getByRole('option', { name: 'Headers' }));
        type('Clave', 'Authorization');

        expect(screen.getByText('Headers de CONNECT')).toBeVisible();
        expect(stored()?.stomp).toEqual({
            connectHeaders: [{ enabled: true, key: 'Authorization', value: '' }],
        });
    });

    it('says its user and password go in the CONNECT, not in a header', async () => {
        fireEvent.click(screen.getByRole('option', { name: 'Auth' }));
        await screen.findByRole('combobox', { name: 'Tipo' });
        choose('Tipo', 'Basic');

        expect(screen.getByText('Envía el usuario y la contraseña en el CONNECT.')).toBeVisible();
    });

    it('says the certificate check reaches both of its TLS schemes', () => {
        expect(screen.getByText('Solo afecta a stomps / wss.')).toBeVisible();
    });

    it('says how each destination is answered for, and what it is asked with', () => {
        fireEvent.click(screen.getByRole('option', { name: 'Suscripciones' }));

        expect(screen.getAllByRole('textbox', { name: 'Destination' })[0]).toHaveTextContent(
            '/queue/a',
        );

        choose('Ack', 'client-individual');
        fireEvent.click(screen.getByRole('button', { name: 'Headers' }));

        expect(byPart('subscription-headers')).toBeVisible();
        expect(stored()?.subscriptions?.[0]?.stomp).toEqual({ ack: 'client-individual' });
    });
});

/** What was saved each time the subscriptions changed: every one of them asks the broker again. */
function savedHeaders(): unknown[] {
    const saved: unknown[] = [];

    onTestFinished(
        connectionsStore.subscribe((next, previous) => {
            const now = next.connections[0]?.subscriptions;

            if (now !== previous.connections[0]?.subscriptions) {
                saved.push(now?.[0]?.stomp?.headers);
            }
        }),
    );

    return saved;
}

function openHeaders(): void {
    fireEvent.click(screen.getByRole('option', { name: 'Suscripciones' }));
    fireEvent.click(screen.getByRole('button', { name: 'Headers' }));
}

function writeCell(name: string, value: string): void {
    const [field] = screen.getAllByRole('textbox', { name });

    if (field === undefined) {
        throw new Error(`no cell named ${name}`);
    }

    field.textContent = value;
    fireEvent.input(field);
}

function pressEscape(): void {
    fireEvent.keyDown(byPart('subscription-headers'), { key: 'Escape' });
}

const SELECTOR = [{ enabled: true, key: 'selector', value: 'n > 5' }];

describe('the headers of a subscription, written in their panel (useHeaderDraft)', () => {
    it('saves them once, as the panel closes', () => {
        const saved = savedHeaders();

        openHeaders();
        writeCell('Clave', 'selector');
        writeCell('Valor', 'n >');
        writeCell('Valor', 'n > 5');

        expect(saved).toEqual([]);
        pressEscape();

        expect(saved).toEqual([SELECTOR]);
    });

    it('saves nothing for a panel left as it was opened', () => {
        const saved = savedHeaders();

        openHeaders();
        writeCell('Clave', 'selector');
        writeCell('Clave', '');
        pressEscape();

        expect(saved).toEqual([]);
    });

    it('saves them when the dialog goes with the panel still open', () => {
        const saved = savedHeaders();

        openHeaders();
        writeCell('Clave', 'selector');
        writeCell('Valor', 'n > 5');
        cleanup();

        expect(saved).toEqual([SELECTOR]);
    });
});
