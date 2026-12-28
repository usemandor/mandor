import type { ChainLog } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { ALONE, shownLogs } from '../../../src/report/shown-logs.js';

function lines(count: number, text = 'x'): ChainLog[] {
    return Array.from({ length: count }, () => ({ level: 'log' as const, text }));
}

describe('the console of a request as it is told', () => {
    it('comes whole while it is short', () => {
        expect(shownLogs(lines(50))).toEqual({ logs: lines(50), omitted: 0 });
    });

    it('keeps its first lines and counts the rest', () => {
        expect(shownLogs(lines(53))).toEqual({ logs: lines(50), omitted: 3 });
    });

    it('cuts the line that passes the most it tells, says how much, and leaves out the rest', () => {
        const long = 'x'.repeat(5_000);
        const { logs, omitted } = shownLogs(lines(10, long));

        expect(logs.slice(0, 3)).toEqual(lines(3, long));
        expect(logs[3]).toEqual({
            level: 'log',
            text: `${'x'.repeat(1_384)}… (3616 more characters)`,
        });
        expect(omitted).toBe(6);
    });

    it('shows the start of a body printed in one line', () => {
        const { logs, omitted } = shownLogs(lines(1, 'x'.repeat(1_000_000)), ALONE);

        expect(logs).toEqual(lines(1, `${'x'.repeat(32_768)}… (967232 more characters)`));
        expect(omitted).toBe(0);
    });

    it('leaves out what comes after a line that fits to the last character', () => {
        expect(shownLogs(lines(2, 'x'.repeat(16_384)))).toEqual({
            logs: lines(1, 'x'.repeat(16_384)),
            omitted: 1,
        });
    });

    it('never cuts a notice of the run', () => {
        const notice: ChainLog = {
            level: 'warn',
            notice: 'lines-cut',
            params: { name: 'y'.repeat(9) },
        };
        const { logs } = shownLogs([{ level: 'log', text: 'x'.repeat(16_380) }, notice]);

        expect(logs[1]).toBe(notice);
    });

    it('tells more of the one that was asked for', () => {
        expect(shownLogs(lines(300), ALONE)).toEqual({ logs: lines(200), omitted: 100 });
    });
});
