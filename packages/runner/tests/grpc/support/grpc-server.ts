import {
    type handleServerStreamingCall,
    type handleUnaryCall,
    Metadata,
    type MethodDefinition,
    Server,
    ServerCredentials,
    status,
} from '@grpc/grpc-js';

import { loadProtoContract } from '@mandor/grpc';

import { addReflection, type Reflection } from './reflection-service.js';

export const PROTO = `syntax = "proto3";
package t;
service Echo {
  rpc Unary(Msg) returns (Msg);
  rpc Split(Msg) returns (stream Msg);
  rpc Join(stream Msg) returns (Msg);
}
message Msg { string text = 1; int32 times = 2; int64 big = 3; }
`;

type Msg = { text: string; times: number; big: string };

/** What the server was told, as it heard it. */
type Heard = { message: Msg; metadata: Record<string, string>; host: string }[];

export type EchoServer = { url: string; heard: Heard; stop: () => void };

const LEAD = Metadata.fromHttp2Headers({ 'x-lead': 'head' });
const TAIL = Metadata.fromHttp2Headers({ 'x-tail': 'foot' });

async function definitionOf(): Promise<Record<string, MethodDefinition<Msg, Msg>>> {
    const contract = await loadProtoContract([{ path: 'echo.proto', text: PROTO }]);
    const read = (bytes: Buffer) => contract.decode('t.Msg', bytes) as Msg;
    const write = (msg: Msg) => Buffer.from(contract.encode('t.Msg', JSON.stringify(msg)));
    const methods = contract.services[0]?.methods ?? [];

    return Object.fromEntries(
        methods.map((method) => [
            method.name,
            {
                path: method.path,
                requestStream: method.kind === 'client',
                responseStream: method.kind === 'server',
                requestDeserialize: read,
                requestSerialize: write,
                responseDeserialize: read,
                responseSerialize: write,
            },
        ]),
    );
}

/** `missing` is refused with a status; `silent` is never answered. */
function unaryOf(heard: Heard): handleUnaryCall<Msg, Msg> {
    return (call, answer) => {
        const metadata = Object.fromEntries(
            Object.entries(call.metadata.getMap()).map(([key, value]) => [key, String(value)]),
        );

        heard.push({ message: call.request, metadata, host: call.getHost() });
        call.sendMetadata(LEAD);

        if (call.request.text === 'silent') {
            return;
        }

        if (call.request.text === 'missing') {
            answer({ code: status.NOT_FOUND, details: 'no such thing', metadata: TAIL });

            return;
        }

        answer(null, call.request, TAIL);
    };
}

/** As many messages as asked; `hang` then leaves the stream open, `fail` ends it refused. */
const split: handleServerStreamingCall<Msg, Msg> = (call) => {
    const { text, times, big } = call.request;

    for (let index = 1; index <= times; index += 1) {
        call.write({ text, times: index, big });
    }

    if (text === 'hang') {
        return;
    }

    if (text === 'fail') {
        call.emit('error', { code: status.ABORTED, details: 'gave up' });

        return;
    }

    call.end();
};

/** A real gRPC server on a port of its own, without TLS; reflection only when it is asked for. */
export async function startEchoServer(reflection?: Reflection): Promise<EchoServer> {
    const server = new Server();
    const heard: Heard = [];
    const credentials = ServerCredentials.createInsecure();

    server.addService(await definitionOf(), { Unary: unaryOf(heard), Split: split });

    if (reflection !== undefined) {
        addReflection(server, reflection);
    }

    const port = await new Promise<number>((resolve, reject) => {
        server.bindAsync('127.0.0.1:0', credentials, (error, bound) => {
            if (error === null) {
                resolve(bound);
            } else {
                reject(error);
            }
        });
    });

    return {
        url: `127.0.0.1:${String(port)}`,
        heard,
        stop: () => {
            server.forceShutdown();
        },
    };
}
