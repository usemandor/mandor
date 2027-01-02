import { failure, success } from '@mandor/ipc';
import { createConnection } from '@mandor/schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { asyncBridge } from '../../../src/renderer/app/async-bridge.js';
import { grpcComposerStore } from '../../../src/renderer/events/composer-events-store.js';
import { connectionsStore } from '../../../src/renderer/features/connections/connections-store.js';
import { inCallTurn } from '../../../src/renderer/grpc-call/call-turn.js';
import { composedCallOf } from '../../../src/renderer/grpc-call/composed-call.js';
import { endSending } from '../../../src/renderer/grpc-call/end-sending.js';
import { liveCallOf, sendableCallOf } from '../../../src/renderer/grpc-call/live-call-of.js';
import { sendOnCall } from '../../../src/renderer/grpc-call/send-on-call.js';
import { startCall } from '../../../src/renderer/grpc-call/start-call.js';
import { startAnotherCall, submitCall } from '../../../src/renderer/grpc-call/submit-call.js';
import { liveOperationsStore } from '../../../src/renderer/operation-composer/live-operations-store.js';

function kind(name: string, of: 'unary' | 'bidi') {
    return {
        comment: null,
        example: '{}',
        input: 'shop.Order',
        kind: of,
        name,
        path: `shop.Orders/${name}`,
    };
}

const CONTRACT = {
    definitions: '{}',
    missing: [],
    services: [
        {
            comment: null,
            name: 'shop.Orders',
            methods: [kind('Get', 'unary'), kind('Talk', 'bidi')],
        },
    ],
};

function compose(method: string, payload = '{"id":"7"}'): void {
    grpcComposerStore.getState().select('alpha', {
        event: method,
        eventName: '',
        eventResource: '',
        payload,
        payloadType: 'json',
        schema: '',
    });
}

function alive() {
    return liveOperationsStore.getState().byConnection['alpha'] ?? [];
}

function spies() {
    return {
        start: vi.spyOn(asyncBridge.ws, 'callStart').mockResolvedValue(success({})),
        send: vi.spyOn(asyncBridge.ws, 'callSend').mockResolvedValue(success({})),
        end: vi.spyOn(asyncBridge.ws, 'callEnd').mockResolvedValue(success({})),
    };
}

/** Waits until everything asked of the calls of the connection has been done. */
async function settled(): Promise<void> {
    await inCallTurn('alpha', () => Promise.resolve());
}

beforeEach(() => {
    vi.restoreAllMocks();
    liveOperationsStore.getState().reset();
    grpcComposerStore.getState().reset();
    connectionsStore.getState().reset();
    vi.spyOn(asyncBridge.ws, 'grpcContract').mockResolvedValue(success(CONTRACT));
});

describe('the calls of a gRPC connection', () => {
    it('reads what the composer holds, without its comments, with the definition used', () => {
        connectionsStore.getState().upsertConnection({
            ...createConnection({
                id: 'alpha',
                name: 'Orders',
                transport: 'grpc',
                url: 'grpc://127.0.0.1:1',
            }),
            grpc: { definition: 'orders' },
        });
        compose('shop.Orders/Get', '{"id":"7"} // the seventh');

        const composed = composedCallOf('alpha');

        expect(composed).toMatchObject({
            definition: 'orders',
            itemPath: null,
            method: 'shop.Orders/Get',
            origin: null,
        });
        expect(composed.message).not.toContain('seventh');
    });

    it('starts a bidi call without its message and writes the next send on it', async () => {
        const { start, send } = spies();

        compose('shop.Orders/Talk');
        submitCall('alpha', 'ws');
        submitCall('alpha', 'ws');
        await settled();

        const callId = alive()[0]?.operationId;

        expect(start).toHaveBeenCalledOnce();
        expect(start.mock.calls[0]?.[0]).not.toHaveProperty('message');
        expect(send).toHaveBeenCalledWith(expect.objectContaining({ callId }));
        expect(alive()).toMatchObject([{ name: 'Orders/Talk', call: { sending: true } }]);
    });

    it('sends a unary method whole with its start, and starts another at each send', async () => {
        const { start, send } = spies();

        compose('shop.Orders/Get');
        submitCall('alpha', 'ws');
        submitCall('alpha', 'ws');
        await settled();

        expect(start).toHaveBeenCalledTimes(2);
        expect(start.mock.calls[0]?.[0]).toHaveProperty('message', '{"id":"7"}');
        expect(send).not.toHaveBeenCalled();
        expect(sendableCallOf(alive(), 'shop.Orders/Get')).toBeUndefined();
        expect(liveCallOf(alive(), 'shop.Orders/Get')).toBe(alive()[1]);
    });

    it('ends the sending after the messages already asked, and the call takes no more', async () => {
        const { send, end } = spies();

        compose('shop.Orders/Talk');
        submitCall('alpha', 'ws');
        await settled();

        const callId = alive()[0]?.operationId ?? '';

        submitCall('alpha', 'ws');
        endSending('alpha', callId);
        await settled();

        expect(end).toHaveBeenCalledWith({ connectionId: 'alpha', callId });
        expect(send.mock.invocationCallOrder[0]).toBeLessThan(end.mock.invocationCallOrder[0] ?? 0);
        expect(sendableCallOf(alive(), 'shop.Orders/Talk')).toBeUndefined();
    });

    it('starts another call of a method while one is alive', async () => {
        const { start } = spies();

        compose('shop.Orders/Talk');
        submitCall('alpha', 'ws');
        startAnotherCall('alpha', 'ws');
        await settled();

        expect(start).toHaveBeenCalledTimes(2);
        expect(alive()).toHaveLength(2);
    });

    it('asks for a method before it calls anything', async () => {
        const { start } = spies();

        await startCall('alpha', 'ws', composedCallOf('alpha'));

        expect(start).not.toHaveBeenCalled();
        expect(connectionsStore.getState().failure?.fault.code).toBe('grpc-method');
        expect(alive()).toEqual([]);
    });

    it('takes a refused call off the list and says why', async () => {
        vi.spyOn(asyncBridge.ws, 'callStart').mockResolvedValue(failure('ws-send-failed', 'down'));
        compose('shop.Orders/Talk');

        await startCall('alpha', 'ws', composedCallOf('alpha'));

        expect(alive()).toEqual([]);
        expect(connectionsStore.getState().failure?.fault.code).toBe('ws-send-failed');
    });

    /** Cancelling it was what the person asked for: there is nothing to tell them. */
    it('says nothing of a call cancelled before it left', async () => {
        vi.spyOn(asyncBridge.ws, 'callStart').mockResolvedValue(
            failure('grpc-call-ended', 'cancelled'),
        );
        compose('shop.Orders/Talk');

        await startCall('alpha', 'ws', composedCallOf('alpha'));

        expect(alive()).toEqual([]);
        expect(connectionsStore.getState().failure).toBeUndefined();
    });

    it('says why a message did not go on a call', async () => {
        vi.spyOn(asyncBridge.ws, 'callSend').mockResolvedValue(failure('grpc-call-ended', 'ended'));
        compose('shop.Orders/Talk');

        await sendOnCall(
            { connectionId: 'alpha', workspaceId: 'ws', callId: 'c1' },
            composedCallOf('alpha'),
        );

        expect(connectionsStore.getState().failure?.fault.code).toBe('grpc-call-ended');
    });
});
