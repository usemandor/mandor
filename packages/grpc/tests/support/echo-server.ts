import {
    type MethodDefinition,
    Server,
    ServerCredentials,
    type ServerOptions,
    type UntypedServiceImplementation,
} from '@grpc/grpc-js';

import { ECHO, type Msg } from './echo-contract.js';

export type TestServer = { port: number; url: string; stop: () => void };

function definitionOf(): Record<string, MethodDefinition<Msg, Msg>> {
    const read = (bytes: Buffer) => ECHO.decode('t.Msg', bytes) as Msg;
    const write = (msg: Msg) => Buffer.from(ECHO.encode('t.Msg', JSON.stringify(msg)));

    return Object.fromEntries(
        (ECHO.services[0]?.methods ?? []).map((method) => [
            method.name,
            {
                path: method.path,
                requestStream: method.kind === 'client' || method.kind === 'bidi',
                responseStream: method.kind === 'server' || method.kind === 'bidi',
                requestDeserialize: read,
                requestSerialize: write,
                responseDeserialize: read,
                responseSerialize: write,
            },
        ]),
    );
}

/** A real gRPC server on a port of its own. */
export function startEchoServer(
    handlers: UntypedServiceImplementation,
    options: { credentials?: ServerCredentials; settings?: ServerOptions } = {},
): Promise<TestServer> {
    const server = new Server(options.settings);
    const credentials = options.credentials ?? ServerCredentials.createInsecure();

    server.addService(definitionOf(), handlers);

    return new Promise((resolve, reject) => {
        server.bindAsync('127.0.0.1:0', credentials, (error, port) => {
            if (error !== null) {
                reject(error);

                return;
            }

            resolve({
                port,
                url: `grpc://127.0.0.1:${String(port)}`,
                stop: () => {
                    server.forceShutdown();
                },
            });
        });
    });
}
