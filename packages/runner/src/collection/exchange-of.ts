import type { Result } from '@mandor/ipc';
import type { HttpResponse } from '@mandor/schema';

import type { CollectionRunStep } from './collection-run.js';

/** What a step tells of the exchange with the server. */
type Exchange = Pick<CollectionRunStep, 'serverMs' | 'redirects'>;

type Answered = Pick<HttpResponse, 'timings' | 'redirects'>;

/**
 * The redirects an answer went through and the time of the exchange alone, which the time of the
 * step, scripts included, hides. No answer tells neither, and no redirect has no key.
 */
export function exchangeOf(answer: Result<Answered>): Exchange {
    if (!answer.ok) {
        return {};
    }

    const { timings, redirects } = answer.value;
    const serverMs = Math.round(timings.totalMs);
    const hops = redirects.map(({ status, from, to, method }) => ({ status, from, to, method }));

    return hops.length === 0 ? { serverMs } : { serverMs, redirects: hops };
}
