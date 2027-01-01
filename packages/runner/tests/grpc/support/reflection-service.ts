import type { Server } from '@grpc/grpc-js';

import { FOUND, LACKING } from './echo-descriptor.js';

/** How a server that describes itself behaves, and what it was asked. */
export type Reflection = { delayMs?: number; asked: string[] };

/** `fileContainingSymbol` is field 4 of a question; anything else is recorded as the list. */
function symbolOf(question: Buffer): string {
    return question[0] === 4 * 8 + 2 ? question.subarray(2).toString() : '(list)';
}

/** Serves reflection `v1`, knowing the echo service and nothing else. */
export function addReflection(server: Server, { asked, delayMs = 0 }: Reflection): void {
    server.addService(
        {
            ServerReflectionInfo: {
                path: '/grpc.reflection.v1.ServerReflection/ServerReflectionInfo',
                requestStream: true,
                responseStream: true,
                requestSerialize: (value: Buffer) => value,
                requestDeserialize: (value: Buffer) => value,
                responseSerialize: (value: Buffer) => value,
                responseDeserialize: (value: Buffer) => value,
            },
        },
        {
            ServerReflectionInfo: (call: NodeJS.EventEmitter & ReflectionCall) => {
                call.on('error', () => undefined);
                call.on('data', (question: Buffer) => {
                    const symbol = symbolOf(question);

                    asked.push(symbol);

                    // timing-policy: a server slower to describe itself than to answer is the subject.
                    setTimeout(() => call.write(symbol === 't.Echo' ? FOUND : LACKING), delayMs);
                });
                call.on('end', () => {
                    call.end();
                });
            },
        },
    );
}

type ReflectionCall = { write: (answer: Buffer) => unknown; end: () => void };
