import { DEFAULT_HANDSHAKE_TIMEOUT_MS } from '../client/client-network.js';
import { RenewalError } from '../client/renewal-error.js';
import type { OpenConnectionRequest } from './connection-requests.js';
import type { LiveConnection } from './live-connection.js';
import { oweRenewed } from './subscription-book.js';

type Renew = NonNullable<OpenConnectionRequest['renew']>;

/** How an attempt that is due goes on: it dials, or it failed before there was a socket. */
type Attempt = { dial: () => void; fail: (error: unknown) => void };

/**
 * Makes the attempt that is due. A connection that came with a way to renew its request asks for
 * it first and dials with the answer; any other dials at once with the one it has.
 */
export function attemptDial(connection: LiveConnection, attempt: Attempt): void {
    const { renew } = connection.request;

    if (renew === undefined) {
        attempt.dial();

        return;
    }

    void renewThenDial(connection, renew, attempt);
}

/**
 * The attempt is the one of `connection.renewing` while it waits: a close, another open, a retry
 * asked by the person or letting the manager go take it from there, and then it does nothing.
 */
async function renewThenDial(
    connection: LiveConnection,
    renew: Renew,
    { dial, fail }: Attempt,
): Promise<void> {
    const cut = new AbortController();
    const held = new Map(connection.subscriptions.held);
    const asked = connection.request.subscriptions ?? [];
    const waitMs = connection.request.handshakeTimeoutMs ?? DEFAULT_HANDSHAKE_TIMEOUT_MS;

    connection.renewing = cut;

    try {
        const renewed = await inTime(renew, cut, waitMs);

        if (connection.renewing === cut) {
            connection.renewing = undefined;
            oweRenewed(connection.subscriptions, { held, asked }, renewed.subscriptions);
            connection.request = { ...renewed, renew };
            dial();
        }
    } catch (error) {
        // A time that ran out aborts the switch too, and it is still this attempt that failed.
        if (connection.renewing === cut) {
            connection.renewing = undefined;
            fail(error);
        }
    }
}

/** The renewal, given up on when it takes as long as a handshake may, and dropped when cut. */
function inTime(
    renew: Renew,
    cut: AbortController,
    waitMs: number,
): Promise<OpenConnectionRequest> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            reject(new RenewalError('timeout'));
            cut.abort();
        }, waitMs);

        function dropped(): void {
            clearTimeout(timer);
            reject(new RenewalError('unknown'));
        }

        cut.signal.addEventListener('abort', dropped, { once: true });
        // Asked from a promise, so one that throws at once is refused like any other.
        void Promise.resolve()
            .then(() => renew(cut.signal))
            .then(resolve, reject)
            .finally(() => {
                clearTimeout(timer);
            });
    });
}
