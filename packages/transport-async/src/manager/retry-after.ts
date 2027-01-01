import type { SocketClosure } from './connection-manager-events.js';
import { isFarewell, isFatalClosure } from './fatal-closure.js';
import type { LiveConnection } from './live-connection.js';
import { NO_RETRIES, scheduleRetry } from './reconnect-policy.js';

/** What a close leads to: another attempt, the end of the tries, or neither. */
type AfterClose = {
    outcome: ReturnType<typeof scheduleRetry>;
    /** Whether the window may open the connection again by itself. */
    gaveUp: { exhausted?: true };
    /** A socket that had opened was answered that there is nothing more to dial for. */
    farewell: boolean;
};

/**
 * Arms the next attempt as the close allows: none when the server asked to be left alone, and no
 * sooner than it asked to be waited. A fatal close also ends the tries, but the window must not
 * open it again by itself. With no tries of its own (a script ran first, or retries are off)
 * nothing was exhausted.
 */
export function retryAfter(
    connection: LiveConnection,
    closure: SocketClosure,
    retry: () => void,
): AfterClose {
    const { transport } = connection.request;

    if (isFarewell(transport, closure)) {
        const farewell = connection.openedOnce && !connection.userClosed;

        return { outcome: 'skipped', gaveUp: {}, farewell };
    }

    const fatal = isFatalClosure(transport, closure);
    const policy = fatal ? NO_RETRIES : connection.policy;
    const outcome = scheduleRetry(connection, policy, retry, connection.client.resumption?.retryMs);
    const exhausted = outcome === 'exhausted' && !fatal && connection.policy.maxAttempts > 0;

    return { outcome, gaveUp: exhausted ? { exhausted: true } : {}, farewell: false };
}
