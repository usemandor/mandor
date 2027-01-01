import type { ClientHttp2Session } from 'node:http2';

/** Whether the server answers an HTTP/2 PING in time. Leaves no timer behind either way. */
export function pingSession(session: ClientHttp2Session, timeoutMs: number): Promise<boolean> {
    const { promise, resolve } = Promise.withResolvers<boolean>();

    if (session.destroyed || session.closed) {
        return Promise.resolve(false);
    }

    function settle(answered: boolean): void {
        clearTimeout(timer);
        session.off('close', silent);
        resolve(answered);
    }

    function silent(): void {
        settle(false);
    }

    const timer = setTimeout(silent, timeoutMs);

    session.once('close', silent);

    const sent = session.ping((error) => {
        settle(error === null);
    });

    // It refuses when too many pings are already waiting for their answer.
    if (!sent) {
        silent();
    }

    return promise;
}
