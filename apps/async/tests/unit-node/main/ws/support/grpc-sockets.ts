import { CHANNELS, type Channel, type Empty, type Result } from '@mandor/ipc';
import { writeGrpcDefinition } from '@mandor/store-fs';
import { expect, vi } from 'vitest';

import { ECHOING } from '../../../../../../../packages/grpc/tests/support/echo-handlers.js';
import {
    startEchoServer,
    type TestServer,
} from '../../../../../../../packages/grpc/tests/support/echo-server.js';

import { startScriptSockets, type ScriptSockets } from './script-sockets.js';

const PROTO = `syntax = "proto3";
package t;
service Echo {
  rpc Unary(Msg) returns (Msg);
  rpc Chat(stream Msg) returns (stream Msg);
}
message Msg { string text = 1; int32 times = 2; bytes blob = 3; }
`;

/** The handlers of the sockets, with a real gRPC server on loopback for them to dial. */
export type GrpcSockets = ScriptSockets & {
    server: TestServer;
    /** A definition of the workspace that says what the server serves. */
    definition: string;
    /** Opens the connection `echo` against a server and waits until its channel is ready. */
    openAndWait: (url?: string) => Promise<void>;
    contract: (definition?: string) => Promise<Result<unknown>>;
    start: (callId: string, message?: string, method?: string) => Promise<Result<Empty>>;
    /** Starts a call of what the server of the connection describes, with no definition. */
    startAsServed: (callId: string, method: string) => Promise<Result<Empty>>;
    send: (callId: string, message: string) => Promise<Result<Empty>>;
    end: (callId: string) => Promise<Result<Empty>>;
    cancel: (callId: string) => Promise<Result<Empty>>;
};

export async function startGrpcSockets(): Promise<GrpcSockets> {
    const sockets = await startScriptSockets();
    const server = await startEchoServer(ECHOING);
    const { id: definition } = await writeGrpcDefinition(sockets.root, 'payments', {
        name: 'echo',
        files: [{ path: 'echo.proto', text: PROTO }],
    });

    function ask(channel: Channel, payload: Record<string, unknown>): Promise<Result<Empty>> {
        return sockets.ipc.call(channel, { connectionId: 'echo', ...payload }) as Promise<
            Result<Empty>
        >;
    }

    const place = { workspaceId: 'payments', origin: null, itemPath: null };

    return {
        ...sockets,
        server,
        definition,
        openAndWait: async (url = server.url) => {
            await sockets.open({ transport: 'grpc', template: { url, headers: {} } });
            await vi.waitFor(
                () => {
                    expect(sockets.states()).toContain('open');
                },
                { timeout: 5_000 },
            );
        },
        contract: (kept) =>
            ask(CHANNELS.wsGrpcContract, {
                workspaceId: 'payments',
                ...(kept === undefined ? {} : { definition: kept }),
            }),
        start: (callId, message, method = 't.Echo/Chat') =>
            ask(CHANNELS.wsCallStart, {
                ...place,
                callId,
                method,
                definition,
                ...(message === undefined ? {} : { message }),
            }),
        startAsServed: (callId, method) => ask(CHANNELS.wsCallStart, { ...place, callId, method }),
        send: (callId, message) => ask(CHANNELS.wsCallSend, { ...place, callId, message }),
        end: (callId) => ask(CHANNELS.wsCallEnd, { callId }),
        cancel: (callId) => ask(CHANNELS.wsCallCancel, { callId }),
        stop: async () => {
            await sockets.stop();
            server.stop();
        },
    };
}
