import type { ConnectionTransport } from '@mandor/schema';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { OtherPayloadForms } from '../../../src/renderer/editor/OtherPayloadForms.js';

function draw(transport: ConnectionTransport | undefined): void {
    render(
        <OtherPayloadForms transport={transport}>
            <button type="button">Format</button>
        </OtherPayloadForms>,
    );
}

describe('the choice of how a payload is read and sent (OtherPayloadForms)', () => {
    it('is not offered to a gRPC call, which is always JSON', () => {
        draw('grpc');

        expect(screen.queryByRole('button')).toBeNull();
    });

    it.each(['websocket', 'mqtt', 'stomp', 'socketio', 'graphql', 'sse', undefined] as const)(
        'is offered with the transport %s',
        (transport) => {
            draw(transport);

            expect(screen.getByRole('button', { name: 'Format' })).toBeInTheDocument();
        },
    );
});
