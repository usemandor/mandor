import type { InteropServer } from '@mandor/interop-core';

/** The protocols a document calls a broker spoken to with STOMP by. */
const STOMP_PROTOCOLS = new Set(['stomp', 'stomps']);

/** Whether a server is a broker spoken to with STOMP, by its protocol. */
export function speaksStomp({ protocol }: InteropServer): boolean {
    return STOMP_PROTOCOLS.has(protocol);
}
