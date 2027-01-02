import { decodedUrlPart } from '../url/decoded-url-part.js';
import { heartbeatText, DEFAULT_STOMP_HEARTBEAT, type StompHeartbeat } from './stomp-heartbeat.js';
import type { StompFrame, StompHeader } from './stomp-frame.js';
import { STOMP_VERSIONS } from './stomp-version.js';

/** What a connection says of itself in its CONNECT frame. */
export type StompGreeting = {
    /**
     * The virtual host asked for. Absent is not said, and the broker uses its own: RabbitMQ turns
     * down whoever names the host of the address, which is none of its virtual hosts.
     */
    host?: string | undefined;
    login?: string | undefined;
    passcode?: string | undefined;
    /** Headers of the person's own; one named as ours takes its place. */
    headers?: Record<string, string> | undefined;
    heartbeat?: StompHeartbeat | undefined;
};

/** The schemes of a bare socket, where a user written in the address has no handshake to ride. */
const BARE: ReadonlySet<string> = new Set(['stomp:', 'stomps:']);

function writtenInAddress(url: URL, part: 'username' | 'password'): string | undefined {
    return BARE.has(url.protocol) && url.username !== '' ? decodedUrlPart(url[part]) : undefined;
}

/** The CONNECT frame of a connection to `url`. */
export function connectFrameOf(url: URL, greeting: StompGreeting): StompFrame {
    const written = Object.entries(greeting.headers ?? {});
    const ours: [string, string | undefined][] = [
        ['accept-version', STOMP_VERSIONS.join(',')],
        ['host', greeting.host],
        ['login', greeting.login ?? writtenInAddress(url, 'username')],
        ['passcode', greeting.passcode ?? writtenInAddress(url, 'password')],
        ['heart-beat', heartbeatText(greeting.heartbeat ?? DEFAULT_STOMP_HEARTBEAT)],
    ];
    const taken = new Set(written.map(([name]) => name));
    const kept = ours.filter(
        (header): header is [string, string] => header[1] !== undefined && !taken.has(header[0]),
    );
    const headers: StompHeader[] = [...kept, ...written];

    return { command: 'CONNECT', headers, body: new Uint8Array() };
}
