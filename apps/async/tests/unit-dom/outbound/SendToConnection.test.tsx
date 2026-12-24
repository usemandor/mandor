import { EditorRail } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ComposedKind } from '../../../src/renderer/composer/composed-kind.js';
import { SendToConnection } from '../../../src/renderer/outbound/components/panel/SendToConnection.js';
import type { OutboundTarget } from '../../../src/renderer/outbound/outbound-port.js';
import { registerOutboundPort } from '../../../src/renderer/outbound/outbound-registry.js';
import { AppProviders } from '../support/app-providers.js';
import { outboundPortOf } from '../support/outbound-port-of.js';

function target(
    id: string,
    live: boolean,
    transport: OutboundTarget['transport'] = 'graphql',
): OutboundTarget {
    return { environmentId: null, id, live, name: id, transport };
}

let release: () => void = () => undefined;

function draw(targets: OutboundTarget[], kind: ComposedKind = 'operation') {
    const onNewConnection = vi.fn();
    const onSend = vi.fn();

    release = registerOutboundPort(
        outboundPortOf({
            send: () => Promise.resolve(),
            subscribe: () => () => undefined,
            targets: () => targets,
        }),
    );
    render(
        <EditorRail label="Editor actions">
            <SendToConnection kind={kind} onNewConnection={onNewConnection} onSend={onSend} />
        </EditorRail>,
        { wrapper: AppProviders },
    );

    return { onNewConnection, onSend };
}

/** Radix opens a popover on the click of its trigger. */
function press(): void {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
}

afterEach(() => {
    cleanup();
    release();
});

describe('the send button of an item', () => {
    it('sends through the only connection that is up without asking', () => {
        const { onSend } = draw([target('alpha', true), target('beta', false)]);

        press();

        expect(onSend).toHaveBeenCalledWith(target('alpha', true));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('asks which one when two are up, and sends through the one picked', () => {
        const { onSend } = draw([target('alpha', true), target('beta', true)]);

        press();
        fireEvent.click(screen.getByRole('button', { name: 'beta' }));

        expect(onSend).toHaveBeenCalledWith(target('beta', true));
    });

    it('lists the shut connections too, so one can be opened and used', () => {
        draw([target('alpha', false), target('beta', false)]);

        press();

        expect(screen.getByRole('button', { name: 'alpha' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'beta' })).toBeVisible();
    });

    it('always ends in the way to a new connection, with none in the workspace', () => {
        const { onNewConnection } = draw([]);

        press();

        expect(screen.getByText('No GraphQL connections in this workspace')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'New GraphQL connection' }));

        expect(onNewConnection).toHaveBeenCalledTimes(1);
    });

    it('offers the new connection beside the ones that exist', () => {
        draw([target('alpha', false), target('beta', false)]);

        press();

        expect(screen.getByRole('button', { name: 'New GraphQL connection' })).toBeVisible();
        expect(screen.queryByText('No GraphQL connections in this workspace')).toBeNull();
    });

    it('closes the list once a connection was picked', () => {
        draw([target('alpha', false), target('beta', false)]);

        press();
        fireEvent.click(screen.getByRole('button', { name: 'alpha' }));

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    /** The list opens on the side of the editor: the left one while the rail is at the right. */
    it('opens its list toward the editor', () => {
        draw([]);
        press();

        expect(screen.getByRole('dialog', { name: 'Send through' })).toHaveAttribute(
            'data-side',
            'left',
        );
    });

    /** A message has no use for a GraphQL connection, up or not. */
    it('offers a message the WebSocket and Socket.IO connections alone', () => {
        const { onSend } = draw(
            [
                target('gql', true),
                target('ws', false, 'websocket'),
                target('io', false, 'socketio'),
            ],
            'message',
        );

        press();

        expect(onSend).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: 'gql' })).toBeNull();
        expect(screen.getByRole('button', { name: 'ws' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'io' })).toBeVisible();
    });

    it.each([
        ['New WebSocket connection', 'websocket'],
        ['New Socket.IO connection', 'socketio'],
    ])('makes a message a %s with nowhere to go', (name, transport) => {
        const { onNewConnection } = draw([target('gql', true)], 'message');

        press();

        expect(
            screen.getByText('No WebSocket or Socket.IO connections in this workspace'),
        ).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name }));

        expect(onNewConnection).toHaveBeenCalledWith(transport);
        expect(screen.queryByRole('dialog')).toBeNull();
    });
});
