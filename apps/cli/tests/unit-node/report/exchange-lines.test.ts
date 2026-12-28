import { describe, expect, it } from 'vitest';

import { redirectLines, timeText } from '../../../src/report/exchange-lines.js';
import { PASSED } from '../support/runs.js';

describe('the exchange of a request as the terminal tells it', () => {
    it('gives the time of the step and, apart, that of the server', () => {
        expect(timeText(PASSED)).toBe('12 ms');
        expect(timeText({ ...PASSED, serverMs: 8 })).toBe('12 ms, server 8 ms');
    });

    it('gives a line per redirect with the method it went on with', () => {
        const from = 'http://a.test/one';
        const to = 'http://a.test/two';

        expect(redirectLines(PASSED)).toEqual([]);
        expect(
            redirectLines({ ...PASSED, redirects: [{ status: 302, from, to, method: 'GET' }] }),
        ).toEqual([`redirect 302 ${from} → GET ${to}`]);
    });
});
