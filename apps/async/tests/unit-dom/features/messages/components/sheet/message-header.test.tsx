import { createSocketIoMessageItem } from '@mandor/schema';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { MessageKind } from '../../../../../../src/renderer/composer/composed-kind.js';
import { MessageHeader } from '../../../../../../src/renderer/features/messages/components/sheet/MessageHeader.js';
import type { HeldMessage } from '../../../../../../src/renderer/features/messages/lib/held-message.js';
import { drawItem } from '../../../../sheet/draw-item.js';

const RESOURCE = 'mandor://local/events/item/order-update';

const MESSAGE: HeldMessage = {
    ...createSocketIoMessageItem({ name: 'order:update' }),
    kind: 'socketio',
};

function draw(writing: boolean): (kind: MessageKind) => void {
    const onRetype = vi.fn<(kind: MessageKind) => void>();

    drawItem(
        RESOURCE,
        <MessageHeader
            message={MESSAGE}
            onRetype={onRetype}
            resource={RESOURCE}
            writing={writing}
        />,
    );

    return onRetype;
}

describe('the head of the sheet of a message', () => {
    it('offers every type of message while it is written', async () => {
        const onRetype = draw(true);

        fireEvent.keyDown(screen.getByRole('combobox', { name: 'Message type' }), {
            key: 'ArrowDown',
        });

        const listbox = await screen.findByRole('listbox');
        const options = within(listbox).getAllByRole('option');

        expect(options.map((option) => option.textContent)).toEqual([
            'WebSocket',
            'Socket.IO',
            'MQTT',
            'STOMP',
            'gRPC',
        ]);
        fireEvent.click(within(listbox).getByRole('option', { name: 'WebSocket' }));
        expect(onRetype).toHaveBeenCalledWith('message');
    });

    it('offers no choice while it is read', () => {
        draw(false);

        expect(screen.queryByRole('combobox')).toBeNull();
    });
});
