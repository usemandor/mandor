import { describe, expect, it } from 'vitest';

import { TRANSPORT_LABELS } from '../../../../src/renderer/features/connections/lib/transport-labels.js';

describe('how a transport names itself', () => {
    it('gives every transport its message key', () => {
        expect(TRANSPORT_LABELS).toEqual({
            graphql: 'transportGraphql',
            mqtt: 'transportMqtt',
            socketio: 'transportSocketio',
            sse: 'transportSse',
            stomp: 'transportStomp',
            grpc: 'transportGrpc',
            websocket: 'transportWebsocket',
        });
    });
});
