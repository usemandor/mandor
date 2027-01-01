import { createServer, type Http2Server, type ServerHttp2Stream } from 'node:http2';
import type { AddressInfo } from 'node:net';

import { writeGrpcDefinition } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type TestIo, testIo } from '../support/test-io.js';

const PROTO = `syntax = "proto3";
package t;
service Echo { rpc Unary(Msg) returns (Msg); }
message Msg { string text = 1; }
`;

/** One frame of gRPC holding `Msg { text: "hi" }`. */
const REPLY = Buffer.from([0, 0, 0, 0, 4, 0x0a, 0x02, 0x68, 0x69]);

let fixture: CliFixture;
let server: Http2Server;
let status: string;

/** Answers the call with this status, and with its message when it is OK. */
function answer(stream: ServerHttp2Stream, status: string): void {
    stream.respond(
        { ':status': 200, 'content-type': 'application/grpc' },
        { waitForTrailers: true },
    );
    stream.on('wantTrailers', () => {
        stream.sendTrailers({ 'grpc-status': status });
    });
    stream.end(status === '0' ? REPLY : Buffer.alloc(0));
}

beforeEach(async () => {
    fixture = await startCliFixture();
    server = createServer();
    status = '0';
    server.on('stream', (stream: ServerHttp2Stream) => {
        stream.resume();
        stream.on('end', () => {
            answer(stream, status);
        });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});

afterEach(async () => {
    server.close();
    await fixture.stop();
});

async function seed(): Promise<void> {
    const { port } = server.address() as AddressInfo;
    const files = [{ path: 'echo.proto', text: PROTO }];
    const { id } = await writeGrpcDefinition(fixture.root, WORKSPACE, { name: 'echo', files });

    await fixture.file('calls/collection.yaml', 'name: Calls\n');
    await fixture.file(
        'calls/greet.yaml',
        `kind: grpc\nname: Greet\nurl: 127.0.0.1:${String(port)}\ngrpc:\n  method: t.Echo/Unary\n  definition: ${id}\n  message: '{}'\n`,
    );
}

function run(args: readonly string[]): TestIo {
    return testIo(['run', ...args], { appData: fixture.appData });
}

describe('mandor run of a saved gRPC request', () => {
    it('sends the call and reports the status it was answered', async () => {
        await seed();

        const sent = run(['Payments/Calls/Greet']);

        await expect(runMandor(sent.io)).resolves.toBe(0);
        expect(sent.out.text()).toContain('0 OK');
        expect(sent.out.text()).toContain('1 passed');
    });

    it('ends 1 and names the status when a strict run is refused', async () => {
        await seed();
        status = '5';

        const sent = run(['Payments/Calls/Greet', '--strict']);

        await expect(runMandor(sent.io)).resolves.toBe(1);
        expect(`${sent.out.text()}${sent.err.text()}`).toContain('5 NOT_FOUND');
    });
});
