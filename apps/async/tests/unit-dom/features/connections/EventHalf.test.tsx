import { shellStore } from '@mandor/shell';
import { allByPart, byPart } from '@mandor/ui/testing';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { composerEventsStore } from '../../../../src/renderer/events/composer-events-store.js';
import { connectionsStore } from '../../../../src/renderer/features/connections/index.js';
import { composedItem } from '../../../../src/renderer/features/connections/lib/composed-item.js';
import { operationComposerStore } from '../../../../src/renderer/operation-composer/operation-composer-store.js';
import { mountConnectionPanel } from './support/mount-connection-panel.js';
import { openComposerEvent } from './support/open-composer-event.js';

beforeEach(() => {
    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

afterEach(() => {
    // The window goes first: resetting a store under a mounted panel is an update outside act.
    cleanup();

    composerEventsStore.getState().reset();
    operationComposerStore.getState().reset();
    connectionsStore.getState().reset();
    shellStore.getState().reset();
});

/** Moves the connection `alpha` to another transport, as its url bar does. */
function dial(transport: 'graphql' | 'websocket'): void {
    const connection = connectionsStore.getState().connections[0];

    if (connection !== undefined) {
        act(() => {
            connectionsStore.getState().upsertConnection({ ...connection, transport });
        });
    }
}

/** What the half of a connection shows while nothing is mounted on it, by what it dials. */
describe('the half of a connection', () => {
    it.each([
        ['websocket', 'No message open'],
        ['socketio', 'No message open'],
        ['graphql', 'No operation open'],
    ] as const)('opens a %s connection empty, saying %s', (transport, title) => {
        mountConnectionPanel(transport);

        expect(within(byPart('nothing-mounted')).getByText(title)).toBeVisible();
        expect(allByPart('connection-operation')).toHaveLength(0);
        expect(allByPart('connection-event')).toHaveLength(0);
    });

    it('offers to write an operation by hand on GraphQL alone', () => {
        mountConnectionPanel('websocket');

        expect(screen.queryByRole('button', { name: 'Write an operation' })).toBeNull();

        dial('graphql');

        expect(screen.getByRole('button', { name: 'Write an operation' })).toBeVisible();
    });

    it('lets a message that is mounted take the half of a WebSocket connection', () => {
        openComposerEvent('alpha');
        mountConnectionPanel('websocket');

        expect(byPart('connection-event')).toBeVisible();
    });

    /** What the transport cannot send is put aside, not lost: it returns with the transport. */
    it('neither draws nor marks a message while the transport takes operations', () => {
        openComposerEvent('alpha');
        mountConnectionPanel('websocket');
        act(() => {
            composerEventsStore.getState().setPayload('alpha', 'hola');
        });

        dial('graphql');

        expect(allByPart('connection-event')).toHaveLength(0);
        expect(within(byPart('nothing-mounted')).getByText('No operation open')).toBeVisible();
        expect(composedItem('alpha')).toBeNull();

        dial('websocket');

        expect(byPart('connection-event')).toBeVisible();
        expect(composerEventsStore.getState().byConnection['alpha']?.payload).toBe('hola');
        expect(composedItem('alpha')).toBe('mandor://demo/payments/item/message/saludo');
    });
});

/** The name the event is emitted to is written in the trail, and only where the transport has one. */
describe('the event name in the trail of the half of an event', () => {
    it('writes it in the last stretch of a Socket.IO connection, from the name it has', () => {
        openComposerEvent('alpha');
        mountConnectionPanel('socketio');

        const field = screen.getByRole('textbox', { name: 'Event' });

        expect(field).toHaveValue('Saludo');

        fireEvent.change(field, { target: { value: 'Despedida' } });

        expect(screen.getByRole('textbox', { name: 'Event' })).toHaveValue('Despedida');
    });

    it.each(['websocket', 'graphql'] as const)('draws no field on a %s connection', (transport) => {
        openComposerEvent('alpha');
        mountConnectionPanel(transport);

        expect(screen.queryByRole('textbox', { name: 'Event' })).toBeNull();
    });

    /** What was typed for an event is not what the next one shows. */
    it('keeps a draft to the event it was typed for', () => {
        openComposerEvent('alpha');
        mountConnectionPanel('socketio');
        fireEvent.change(screen.getByRole('textbox', { name: 'Event' }), {
            target: { value: 'Despedida' },
        });
        act(() => {
            composerEventsStore.getState().select('alpha', {
                eventName: 'Otro',
                eventResource: 'mandor://demo/payments/item/message/otro',
                payload: '',
                payloadType: 'json',
                schema: '',
                expectAck: { enabled: false, timeoutMs: 10_000 },
            });
        });

        expect(screen.getByRole('textbox', { name: 'Event' })).toHaveValue('Otro');
    });
});

/** Every section of the event leads its rail with the send, and the ack where there is one. */
describe('the rail of the sections of an event', () => {
    function railNames(): (string | null)[] {
        return within(screen.getByRole('toolbar', { name: 'Editor actions' }))
            .getAllByRole('button')
            .map((button) => button.getAttribute('aria-label'));
    }

    it('leads with the send, then the ack on Socket.IO, then the tools of the editor', async () => {
        openComposerEvent('alpha');
        mountConnectionPanel('socketio');
        await editorAt(0);

        expect(railNames().slice(0, 3)).toEqual(['Send', 'Wait for ack', 'Language']);
        expect(screen.getByRole('button', { name: 'Wait for ack' })).toHaveAttribute(
            'aria-pressed',
            'false',
        );
    });

    it('leaves the ack out on a WebSocket connection', async () => {
        openComposerEvent('alpha');
        mountConnectionPanel('websocket');
        await editorAt(0);

        expect(railNames().slice(0, 2)).toEqual(['Send', 'Language']);
        expect(screen.queryByRole('button', { name: 'Wait for ack' })).toBeNull();
    });
});
