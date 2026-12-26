import { STALL_AFTER_SECONDS } from './stall-after.js';

/**
 * How a transfer that stopped is given up by whoever talks to the host, and not by git alone.
 * Git is ended when a call is cancelled or goes silent, but the helper it speaks http through
 * and the ssh it launches are processes of their own: left to themselves, they stay for as
 * long as the host keeps the connection. A slow transfer that advances is never cut.
 *
 * One silence is out of reach: a host that takes an https connection and never agrees on it is
 * waited for as long as the helper waits to connect, five minutes by the default of curl, which
 * git has no setting for.
 */

/**
 * Under a byte a second for that long is a transfer that stopped. Git hands the setting down to
 * its http helper.
 */
export function httpStall(): string[] {
    return ['http.lowSpeedLimit=1', `http.lowSpeedTime=${String(STALL_AFTER_SECONDS)}`];
}

/** How many times ssh asks a silent host whether it is there before it gives up. */
const ASKS = 4;

/**
 * The ssh git runs when the person has set none: a host has that long to answer, and one that
 * stops answering is asked for that long before it is given up. A host that is there answers
 * however slow its transfer goes.
 */
export function sshStallCommand(): string {
    const answer = String(STALL_AFTER_SECONDS);
    const beat = String(Math.ceil(STALL_AFTER_SECONDS / ASKS));

    return `ssh -o ConnectTimeout=${answer} -o ServerAliveInterval=${beat} -o ServerAliveCountMax=${String(ASKS)}`;
}

/** `ssh://…` or the short `host:path`; one letter before the colon is a drive of Windows. */
const SSH_ADDRESS = /^(?:(?:git\+)?ssh:\/\/|[^/\\:]{2,}:(?!\/\/))/iu;

export function isSshUrl(url: string): boolean {
    return SSH_ADDRESS.test(url);
}
