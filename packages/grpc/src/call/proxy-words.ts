import type { CallEnd, ConnectFailure } from './call-report.js';
import { connectionWords } from './connection-words.js';
import type { Ending } from './ending.js';

/** The failures that are the proxy's doing. */
const OF_THE_PROXY: ReadonlySet<ConnectFailure | undefined> = new Set<ConnectFailure>([
    'proxy',
    'proxy-auth',
]);

/**
 * What a proxy that failed did. The library keeps that to its own log and ends the call with no
 * words, so it is told from what was seen of the request to the proxy.
 */
export function proxyWordsOf(
    { proxy, record, status }: Ending,
    failure: ConnectFailure | undefined,
): Partial<Pick<CallEnd, 'message'>> {
    if (proxy === undefined || !OF_THE_PROXY.has(failure)) {
        return {};
    }

    const { proxyStatus, proxyError } = record.dial;

    if (proxyStatus !== undefined) {
        return { message: `the proxy ${proxy} answered ${String(proxyStatus)}` };
    }

    const why = proxyError ?? connectionWords(status.details);

    return { message: `the proxy ${proxy} failed: ${why}` };
}
