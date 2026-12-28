import type { ChainLog } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { cappedRequests, sentRequest } from '../../../src/mcp/run-view.js';

function request(at: number, passed: boolean, logs: ChainLog[] = []) {
    return { id: String(at), passed, logs };
}

describe('the requests of a run as an agent reads them', () => {
    it('come whole while there are few and they say little', () => {
        const all = [request(1, true), request(2, false)];

        expect(cappedRequests(all)).toEqual({ requests: all });
    });

    it('cut each console and count what was left out', () => {
        const logs = Array.from({ length: 60 }, () => ({ level: 'log' as const, text: 'x' }));
        const [only] = cappedRequests([request(1, true, logs)]).requests;

        expect(only?.logs).toHaveLength(50);
        expect(only).toMatchObject({ logsOmitted: 10 });
    });

    it('tell more of the console of one sent alone, and count the rest all the same', () => {
        const logs = Array.from({ length: 20_000 }, () => ({ level: 'log' as const, text: 'x' }));
        const sent = sentRequest(request(1, true, logs));

        expect(sent.logs).toHaveLength(200);
        expect(sent).toMatchObject({ id: '1', logsOmitted: 19_800 });
        expect(sentRequest(request(1, true))).toEqual(request(1, true));
    });

    it('keep the failed ones past the most listed, in the order they ran', () => {
        const all = Array.from({ length: 130 }, (_, at) => request(at, at !== 2 && at !== 129));
        const shown = cappedRequests(all);
        const ids = shown.requests.map(({ id }) => id);

        expect(shown.requestsOmitted).toBe(30);
        expect(ids).toHaveLength(100);
        expect(ids.slice(0, 4)).toEqual(['0', '1', '2', '3']);
        expect(ids.at(-1)).toBe('129');
    });
});
