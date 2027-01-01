import { negotiateBeats, type StompHeartbeat } from './stomp-heartbeat.js';
import { headerOf, type StompFrame } from './stomp-frame.js';
import { StompProtocolError } from './stomp-protocol-error.js';
import { isStompVersion, type StompVersion } from './stomp-version.js';

export type StompAgreement = { version: StompVersion; beats: StompHeartbeat };

const NO_BEATS: StompHeartbeat = { sendMs: 0, receiveMs: 0 };

/** The versions that have no beats to agree on. */
const BEATLESS: ReadonlySet<StompVersion> = new Set(['1.0']);

/**
 * What a CONNECTED frame agreed to, against what the CONNECT asked. A server that names no
 * version speaks 1.0, which has no beats.
 */
export function readConnected(connect: StompFrame, connected: StompFrame): StompAgreement {
    const version = headerOf(connected, 'version') ?? '1.0';

    if (!isStompVersion(version)) {
        throw new StompProtocolError('protocol', `the server chose the unknown version ${version}`);
    }

    const beats = BEATLESS.has(version)
        ? NO_BEATS
        : negotiateBeats(headerOf(connect, 'heart-beat'), headerOf(connected, 'heart-beat'));

    return { version, beats };
}
