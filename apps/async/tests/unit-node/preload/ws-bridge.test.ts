import { bridgeKitOf } from '@mandor/host/bridge-kit';
import { CHANNELS } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import { createWsBridge } from '../../../src/preload/ws-bridge.js';
import { spyBridgeIpc } from '@mandor/host/testing/bridge';

describe('the ws bridge of the preload', () => {
    it('drives the socket through the channels that own it', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createWsBridge(bridgeKitOf(ipc));

        await bridge.open({
            connectionId: 'echo',
            workspaceId: 'ws',
            environmentId: null,
            transport: 'websocket',
            template: { url: 'wss://example.com' },
        });
        await bridge.send({
            connectionId: 'echo',
            workspaceId: 'ws',
            template: '{{url}}',
            origin: null,
            itemPath: null,
        });
        await bridge.close({ connectionId: 'echo' });
        await bridge.checkLines();

        expect(ipc.calls).toEqual([
            [
                CHANNELS.wsOpen,
                {
                    connectionId: 'echo',
                    workspaceId: 'ws',
                    environmentId: null,
                    transport: 'websocket',
                    template: { url: 'wss://example.com' },
                },
            ],
            [
                CHANNELS.wsSend,
                {
                    connectionId: 'echo',
                    workspaceId: 'ws',
                    template: '{{url}}',
                    origin: null,
                    itemPath: null,
                },
            ],
            [CHANNELS.wsClose, { connectionId: 'echo' }],
            [CHANNELS.wsCheckLines, {}],
        ]);
    });

    it('drives the operations and the schema of a GraphQL socket through their own channels', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createWsBridge(bridgeKitOf(ipc));
        const operationId = '8f14e45f-ceea-4b7a-9d1a-1b2c3d4e5f60';
        const asked = {
            connectionId: 'feed',
            workspaceId: 'ws',
            environmentId: null,
            url: 'wss://example.com/graphql',
        };

        await bridge.operationStart({
            connectionId: 'feed',
            workspaceId: 'ws',
            operationId,
            block: { query: '{ hello }', variables: '' },
            origin: null,
            itemPath: null,
        });
        await bridge.operationStop({ connectionId: 'feed', operationId });
        await bridge.readGraphqlSchema(asked);
        await bridge.introspectGraphqlSchema(asked);

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.wsOperationStart,
            CHANNELS.wsOperationStop,
            CHANNELS.wsGraphqlSchemaRead,
            CHANNELS.wsGraphqlIntrospect,
        ]);
        expect(ipc.calls[2]?.[1]).toEqual(asked);
    });

    it('asks the contract and drives the calls of a gRPC connection, each on its channel', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createWsBridge(bridgeKitOf(ipc));
        const call = { connectionId: 'pay', callId: '6a1f8c2e-1111-4222-8333-944455566677' };
        const sent = { ...call, workspaceId: 'ws', origin: null, itemPath: null, message: '{}' };

        await bridge.grpcContract({ connectionId: 'pay', workspaceId: 'ws' });
        await bridge.callStart({ ...sent, method: 't.Echo/Chat' });
        await bridge.callSend(sent);
        await bridge.callEnd(call);
        await bridge.callCancel(call);

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.wsGrpcContract,
            CHANNELS.wsCallStart,
            CHANNELS.wsCallSend,
            CHANNELS.wsCallEnd,
            CHANNELS.wsCallCancel,
        ]);
    });

    it('asks and ends a subscription through their own channels', async () => {
        const ipc = spyBridgeIpc();
        const bridge = createWsBridge(bridgeKitOf(ipc));
        const named = { connectionId: 'broker', workspaceId: 'ws' };

        await bridge.subscribe({ ...named, subscription: { destination: 'a/#', enabled: true } });
        await bridge.unsubscribe({ ...named, destination: 'a/#' });

        expect(ipc.calls.map(([channel]) => channel)).toEqual([
            CHANNELS.wsSubscribe,
            CHANNELS.wsUnsubscribe,
        ]);
    });

    it('answers for a received message through its own channel', async () => {
        const ipc = spyBridgeIpc();

        await createWsBridge(bridgeKitOf(ipc)).acknowledge({
            connectionId: 'broker',
            messageId: 'm-1',
        });

        expect(ipc.calls).toEqual([
            [CHANNELS.wsAcknowledge, { connectionId: 'broker', messageId: 'm-1' }],
        ]);
    });

    it('delivers a state push and stops at the unsubscribe', () => {
        const ipc = spyBridgeIpc();
        const seen: unknown[] = [];
        const stop = createWsBridge(bridgeKitOf(ipc)).onState((push) => seen.push(push));

        ipc.emit(CHANNELS.wsState, { connectionId: 'echo', state: 'open' });
        stop();
        ipc.emit(CHANNELS.wsState, { connectionId: 'echo', state: 'closed' });

        expect(seen).toEqual([{ connectionId: 'echo', state: 'open' }]);
        expect(ipc.listeners.get(CHANNELS.wsState)).toEqual([]);
    });

    it('delivers a batch of activity and stops at the unsubscribe', () => {
        const ipc = spyBridgeIpc();
        const seen: unknown[] = [];
        const stop = createWsBridge(bridgeKitOf(ipc)).onActivity((push) => seen.push(push));
        const push = {
            connectionId: 'echo',
            environmentId: 'dev',
            records: [{ direction: 'in', data: 'hello', at: 12, origin: 'Echo' }],
        };

        ipc.emit(CHANNELS.wsActivity, push);
        stop();
        ipc.emit(CHANNELS.wsActivity, { ...push, records: [] });

        expect(seen).toEqual([push]);
        expect(ipc.listeners.get(CHANNELS.wsActivity)).toEqual([]);
    });

    /**
     * State and activity arrive validated at this edge; a push that does not parse is a bug in
     * main, and it is louder thrown than quietly believed.
     */
    it('refuses a state push that does not match its schema', () => {
        const ipc = spyBridgeIpc();

        createWsBridge(bridgeKitOf(ipc)).onState(() => undefined);

        expect(() => {
            ipc.emit(CHANNELS.wsState, { connectionId: 'echo', state: 'melted' });
        }).toThrow();
    });

    it('refuses an activity push that does not match its schema', () => {
        const ipc = spyBridgeIpc();

        createWsBridge(bridgeKitOf(ipc)).onActivity(() => undefined);

        expect(() => {
            ipc.emit(CHANNELS.wsActivity, {
                connectionId: 'echo',
                environmentId: 'dev',
                records: [{ direction: 'sideways', data: 'hello', at: 12 }],
            });
        }).toThrow();
    });
});
