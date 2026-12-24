import { createMessageItem } from '@mandor/schema';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MessageToolbar } from '../../../../../../src/renderer/features/messages/components/panel/MessageToolbar.js';
import type { HeldMessage } from '../../../../../../src/renderer/features/messages/lib/held-message.js';

import { AppProviders } from '../../../../support/app-providers.js';

const WEBSOCKET: HeldMessage = {
    ...createMessageItem({ name: 'Pedido creado', channel: 'pedidos.creado' }),
    kind: 'message',
};
const SOCKETIO: HeldMessage = {
    ...createMessageItem({ name: 'Pedido creado' }),
    kind: 'socketio',
};

function draw(message: HeldMessage = WEBSOCKET) {
    const onChange = vi.fn();

    render(<MessageToolbar message={message} name={message.name} onChange={onChange} />, {
        wrapper: AppProviders,
    });

    return onChange;
}

afterEach(cleanup);

describe('the toolbar of a message', () => {
    it('shows the channel the message goes out on', () => {
        draw();

        expect(screen.getByRole('textbox', { name: 'Channel' })).toHaveTextContent(
            'pedidos.creado',
        );
    });

    it.each([
        ['pedidos.pagado', 'pedidos.pagado'],
        ['  ', undefined],
    ])('hands out the channel typed as %j', (typed, channel) => {
        const onChange = draw();
        const field = screen.getByRole('textbox', { name: 'Channel' });

        field.textContent = typed;
        fireEvent.input(field);

        expect(onChange).toHaveBeenCalledWith({ channel });
    });

    /** A Socket.IO message with no event of its own goes out under its name, and says so. */
    it('asks a Socket.IO message for its event, with its name while there is none', () => {
        const onChange = draw(SOCKETIO);
        const field = screen.getByRole('textbox', { name: 'Event' });

        expect(screen.queryByRole('textbox', { name: 'Channel' })).toBeNull();
        expect(field).toHaveTextContent('');
        expect(field).toHaveAttribute('data-placeholder', 'Pedido creado');

        field.textContent = 'order:created';
        fireEvent.input(field);

        expect(onChange).toHaveBeenCalledWith({ event: 'order:created' });
    });

    /** How the payload is read and the send sit in the rail of the editor, beside the text. */
    it('holds neither the payload type nor the send', () => {
        draw();

        expect(screen.queryByRole('combobox', { name: 'Payload type' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    });
});
