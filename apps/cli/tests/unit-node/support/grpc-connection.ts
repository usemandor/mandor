// What a test of `test_connection` over gRPC is run on: the contract, the server behind the
// connection and the messages saved for its methods.
import type { UntypedServiceImplementation } from '@grpc/grpc-js';
import { writeGrpcDefinition } from '@mandor/store-fs';

import { ECHOING } from '../../../../../packages/grpc/tests/support/echo-handlers.js';
import {
    startEchoServer,
    type TestServer,
} from '../../../../../packages/grpc/tests/support/echo-server.js';
import { type ConnectionFixture, startConnectionFixture } from './connection-fixture.js';

const PROTO = `syntax = "proto3";
package t;
service Echo {
  rpc Unary(Msg) returns (Msg);
  rpc Split(Msg) returns (stream Msg);
  rpc Join(stream Msg) returns (Msg);
  rpc Chat(stream Msg) returns (stream Msg);
}
message Msg { string text = 1; int32 times = 2; bytes blob = 3; }
`;

type Options = { deadlineMs?: number };

export type Frames = Awaited<ReturnType<ConnectionFixture['test']>>['frames'];

export type GrpcFixture = ConnectionFixture & {
    /** The connection `service`, its methods read from a saved definition. */
    defined: (url: string, options?: Options) => Promise<void>;
    /** `service` on a server that answers with these handlers. */
    connected: (handlers?: UntypedServiceImplementation, options?: Options) => Promise<void>;
    /** A message saved for a method of `t.Echo`. */
    message: (name: string, method: string, text: string) => Promise<string>;
    /** A server a test started itself, stopped with the rest. */
    serve: (server: TestServer) => void;
};

export async function startGrpcFixture(): Promise<GrpcFixture> {
    const fixture = await startConnectionFixture();
    const servers: TestServer[] = [];

    async function defined(url: string, options: Options = {}): Promise<void> {
        const files = [{ path: 't.proto', text: PROTO }];
        const { id } = await writeGrpcDefinition(fixture.cli.realtimeRoot, 'chat', {
            name: 'echo',
            files,
        });

        await fixture.connection('service', {
            transport: 'grpc',
            url,
            grpc: { definition: id, ...options },
        });
    }

    return {
        ...fixture,
        defined,
        async connected(handlers = {}, options = {}) {
            const server = await startEchoServer({ ...ECHOING, ...handlers });

            servers.push(server);
            await defined(server.url, options);
        },
        message: (name, method, text) =>
            fixture.saved(name, 'grpc', {
                method: `t.Echo/${method}`,
                payload: `// said by the test\n{ "text": "${text}" }`,
                payloadType: 'json',
                schema: '',
            }),
        serve: (server) => {
            servers.push(server);
        },
        async stop() {
            await fixture.stop();

            for (const server of servers) {
                server.stop();
            }
        },
    };
}

/** What each frame of a call is, with which way it went. */
export function told(frames: Frames): string[] {
    return frames.map(({ direction, grpc }) => `${direction} ${String(grpc?.frame)}`);
}
