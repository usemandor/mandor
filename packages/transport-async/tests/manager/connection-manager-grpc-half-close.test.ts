// This side says it sends no more only after what it sent before that has left.
import { describe, expect, it } from 'vitest';

import { ECHOING } from '../../../grpc/tests/support/echo-handlers.js';
import { call, echoing, ID, managed, told } from '../support/managed-grpc.js';
import { waitFor } from '../support/wait-for.js';

describe('the half-close of a managed gRPC call', () => {
    it('says it sends no more after the message sent just before', async () => {
        const server = await echoing();
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Chat'));
        await Promise.all([
            manager.calls.send({ connectionId: ID, callId: 'one', message: '{}' }),
            manager.calls.end({ connectionId: ID, callId: 'one' }),
        ]);

        await waitFor(() => {
            expect(told(records)).toContain('half-close');
        });
        expect(told(records).slice(0, 3)).toEqual(['start', 'message out', 'half-close']);
    });

    it('says a waiting call sends no more once it left with all it was sent', async () => {
        const server = await echoing(ECHOING, { 'grpc.max_concurrent_streams': 1 });
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Chat'));
        await manager.calls.start(call('Chat', 'two'));
        await manager.calls.send({ connectionId: ID, callId: 'two', message: '{}' });
        await manager.calls.end({ connectionId: ID, callId: 'two' });

        expect(told(records, 'two')).not.toContain('half-close');
        await manager.calls.end({ connectionId: ID, callId: 'one' });

        await waitFor(() => {
            expect(told(records, 'two')).toContain('half-close');
        });
        expect(told(records, 'two').slice(0, 4)).toEqual([
            'waiting',
            'start',
            'message out',
            'half-close',
        ]);
    });

    it('is not said of a message that never left', async () => {
        const server = await echoing(ECHOING, { 'grpc.max_concurrent_streams': 1 });
        const { manager, records } = await managed(server.url);

        await manager.calls.start(call('Chat'));
        await manager.calls.start(call('Chat', 'two'));
        await manager.calls.send({ connectionId: ID, callId: 'two', message: '{}' });
        await manager.calls.end({ connectionId: ID, callId: 'two' });
        await manager.calls.cancel({ connectionId: ID, callId: 'two' });

        await waitFor(() => {
            expect(told(records, 'two')).toContain('end');
        });
        expect(told(records, 'two')).not.toContain('half-close');
    });
});
