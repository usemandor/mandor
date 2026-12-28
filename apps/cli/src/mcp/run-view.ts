import type { ChainLog } from '@mandor/schema';

import { ALONE, shownLogs } from '../report/shown-logs.js';

/** How many requests the answer of a run lists. */
const MOST_REQUESTS = 100;

type Listed = { passed: boolean; logs: readonly ChainLog[] };

type Told = ReturnType<typeof shownLogs>;

function withLogs<Request extends Listed>(request: Request, { logs, omitted }: Told) {
    return { ...request, logs, ...(omitted === 0 ? {} : { logsOmitted: omitted }) };
}

/** The one request that was sent, with more of its console than a run tells of each. */
export function sentRequest<Request extends Listed>(request: Request) {
    return withLogs(request, shownLogs(request.logs, ALONE));
}

/**
 * The requests of a run as an agent reads them, in the order they ran: each console cut to its
 * first lines and, past the most an answer lists, the failed ones before the rest. What is left
 * out is counted, and `send_request` tells more of any of them.
 */
export function cappedRequests<Request extends Listed>(all: readonly Request[]) {
    const failed = all.filter((request) => !request.passed).slice(0, MOST_REQUESTS);
    const passed = all.filter((request) => request.passed).slice(0, MOST_REQUESTS - failed.length);
    const kept = new Set([...failed, ...passed]);
    const requests = all.filter((request) => kept.has(request));
    const omitted = all.length - requests.length;

    const shown = requests.map((request) => withLogs(request, shownLogs(request.logs)));

    return { requests: shown, ...(omitted === 0 ? {} : { requestsOmitted: omitted }) };
}
