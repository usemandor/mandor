import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TransportSelect } from '../../../../src/renderer/features/connections/components/panel/TransportSelect.js';

afterEach(cleanup);

function draw(value: 'graphql' | 'socketio' | 'websocket', onChange = vi.fn()) {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider delayDuration={0}>
                <TransportSelect onChange={onChange} value={value} />
            </TooltipProvider>
        </MessagesProvider>,
    );

    return onChange;
}

function openList(name: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name }), { button: 0, ctrlKey: false });
}

describe('the transport of the bar', () => {
    /** The mark is all the bar draws; the name is read, not seen. */
    it('shows only its mark and is named after the transport the connection speaks', async () => {
        draw('graphql');

        const trigger = screen.getByRole('button', { name: 'Connection type: GraphQL' });

        expect(trigger).toHaveTextContent('');
        expect(trigger.querySelector('[data-part="transport-logo"]')).not.toBeNull();

        act(() => {
            trigger.focus();
        });

        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent(
            'Connection type: GraphQL',
        );
    });

    it('offers every transport, whichever one is in use', () => {
        draw('socketio');
        openList('Connection type: Socket.IO');

        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'WebSocket',
            'Socket.IO',
            'GraphQL',
            'Server-Sent Events',
            'MQTT',
            'STOMP',
            'gRPC',
        ]);
        expect(document.querySelector('[data-part="menu-content"]')).toHaveAttribute(
            'data-fit-trigger',
        );
    });

    it('hands over the transport that was chosen', () => {
        const onChange = draw('websocket');

        openList('Connection type: WebSocket');
        fireEvent.click(screen.getByRole('menuitem', { name: 'GraphQL' }));

        expect(onChange).toHaveBeenCalledWith('graphql');
    });
});
