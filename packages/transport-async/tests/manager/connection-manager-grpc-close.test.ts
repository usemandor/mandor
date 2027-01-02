import { constants } from 'node:http2';

import { afterEach, describe, expect, it } from 'vitest';

import { ECHO, echoMethod } from '../../../grpc/tests/support/echo-contract.js';
import { ECHOING } from '../../../grpc/tests/support/echo-handlers.js';
import { startEchoServer } from '../../../grpc/tests/support/echo-server.js';
import { startRawServer } from '../../../grpc/tests/support/raw-server.js';
import { startRelay } from '../../../grpc/tests/support/relay.js';
import { started } from '../../../grpc/tests/support/started.js';
import type { ActivityRecord } from '../../src/index.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { ConnectionManager } from '../../src/manager/connection-manager.js';
import { waitFor } from '../support/wait-for.js';

const ID = 'service';
const closers: (() => void)[] = [];

afterEach(() => {
    closers.splice(0).forEach((close) => {
        close();
    });
});

/** One frame as a line: its call, what it says and, of an end, how and by whom. */
function lineOf({ grpc, unsent }: ActivityRecord): string {
    const { frame = '', callId = '', status } = grpc ?? {};
    const said = unsent === true ? 'unsent' : frame;

    return frame === 'end'
        ? `${callId} ${said} ${String(status?.name)} ${String(status?.source)}`
        : `${callId} ${said}`;
}

/** What a connection told, frames and states in the one order they came. */
async function logged(url: string, how: Partial<OpenConnectionRequest> = {}) {
    const log: string[] = [];
    const causes: string[] = [];
    const request: OpenConnectionRequest = { connectionId: ID, transport: 'grpc', url, ...how };
    const manager = new ConnectionManager(
        {
            onState: ({ state }) => {
                log.push(state);
            },
            onActivity: ({ records }) => {
                log.push(...records.map(lineOf));

                const lost = records.filter(({ grpc }) => grpc?.frame === 'lost');

                causes.push(...lost.map(({ grpc }) => grpc?.status?.message ?? ''));
            },
        },
        { reconnect: { baseMs: 5, ceilingMs: 5, maxAttempts: 0, spread: 0 } },
    );

    closers.push(() => {
        manager.disposeAll();
    });
    await manager.open(request);

    return { manager, log, causes, request };
}

async function call(manager: ConnectionManager, callId: string): Promise<void> {
    const method = echoMethod('Chat');

    await manager.calls.start({ connectionId: ID, callId, contract: ECHO, method });
}

function of(log: readonly string[], callId: string): string[] {
    return log.filter((line) => line.startsWith(`${callId} `) && !line.endsWith('metadata'));
}

describe('the calls of a connection that ends', () => {
    it('says each call was cancelled by this side before it says it closed', async () => {
        const server = await started(startEchoServer(ECHOING));
        const { manager, log } = await logged(server.url);

        await call(manager, 'one');
        await call(manager, 'two');
        await manager.close({ connectionId: ID });

        await waitFor(() => {
            expect(log.at(-1)).toBe('closed');
        });
        expect(of(log, 'one')).toEqual(['one start', 'one end CANCELLED client']);
        expect(of(log, 'two')).toEqual(['two start', 'two end CANCELLED client']);
        expect(log.indexOf('two end CANCELLED client')).toBeLessThan(log.indexOf('closing'));
    });

    it('gives a message that had not left as unsent, and ends a call still waiting', async () => {
        const server = await started(
            startEchoServer(ECHOING, { settings: { 'grpc.max_concurrent_streams': 1 } }),
        );
        const { manager, log } = await logged(server.url);

        await call(manager, 'one');
        await call(manager, 'two');
        await manager.calls.send({ connectionId: ID, callId: 'two', message: '{}' });
        await manager.close({ connectionId: ID });

        expect(of(log, 'two')).toEqual(['two waiting', 'two unsent', 'two end CANCELLED client']);
    });

    it('ends the calls of the socket another takes the id of', async () => {
        const server = await started(startEchoServer(ECHOING));
        const { manager, log, request } = await logged(server.url);

        await call(manager, 'one');
        await manager.open(request);

        expect(of(log, 'one')).toEqual(['one start', 'one end CANCELLED client']);
    });

    it('gives each call up once, as lost and with why, when the line is cut', async () => {
        let calls = 0;
        const server = await started(
            startEchoServer({
                ...ECHOING,
                Chat: () => {
                    calls += 1;
                },
            }),
        );
        const relay = await started(startRelay(server.port));
        const { manager, log, causes } = await logged(relay.url);

        await call(manager, 'one');
        await call(manager, 'two');
        await waitFor(() => {
            expect(calls).toBe(2);
        });
        relay.cut();

        await waitFor(() => {
            expect(log).toContain('closed');
        });
        await manager.close({ connectionId: ID });
        expect(of(log, 'one')).toEqual(['one start', 'one lost']);
        expect(of(log, 'two')).toEqual(['two start', 'two lost']);
        expect(causes.filter((cause) => cause !== '')).toHaveLength(2);
    });

    it('leaves a call to its line after a goodbye, and gives it up when that line goes', async () => {
        const server = await started(startRawServer(() => undefined));
        const { manager, log, causes } = await logged(server.url);

        await call(manager, 'one');
        server.sessions[0]?.goaway(constants.NGHTTP2_NO_ERROR, 1);

        await waitFor(() => {
            expect(log).toContain('closed');
        });
        expect(of(log, 'one')).toEqual(['one start']);
        server.sessions[0]?.destroy();

        await waitFor(() => {
            expect(of(log, 'one')).toEqual(['one start', 'one lost']);
        });
        expect(causes).toHaveLength(1);
    });
});
