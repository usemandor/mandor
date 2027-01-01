import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { IncomingMessageMark } from '../../../src/components/message/IncomingMessageMark.js';

function draw(transport: 'socketio' | 'stomp' | 'websocket'): void {
    render(
        <MessagesProvider preferences={{ language: 'es' }}>
            <TooltipProvider delayDuration={0}>
                <IncomingMessageMark transport={transport} />
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('the mark of a message the server sends', () => {
    it.each([
        ['websocket', 'Lo envía el servidor por WebSocket'],
        ['socketio', 'Lo envía el servidor por Socket.IO'],
        ['stomp', 'Lo envía el servidor por STOMP'],
    ] as const)('says who sends it and over what, on %s', (transport, words) => {
        draw(transport);

        expect(screen.getByRole('img', { name: words })).toHaveClass('text-text-iris');
    });

    it('says the same to the pointer', async () => {
        draw('socketio');

        fireEvent.pointerMove(byPart('incoming-mark'), { pointerType: 'mouse' });

        expect(await screen.findByRole('tooltip')).toHaveTextContent(
            'Lo envía el servidor por Socket.IO',
        );
    });

    it('is the arrow alone, the size of the glyph it stands for and with no ground', () => {
        draw('websocket');

        expect(byPart('incoming-mark').querySelector('svg')).toHaveAttribute('width', '16');
        expect(byPart('incoming-mark').className).not.toMatch(/\bbg-/u);
    });
});
