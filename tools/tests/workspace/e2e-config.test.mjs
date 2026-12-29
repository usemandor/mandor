import { describe, expect, it } from 'vitest';

import { E2E_CONFIG, e2eConfigOf } from '../../workspace/e2e-config.mjs';

const ASYNC_SPECS = new URL('../../../apps/async/tests/e2e/', import.meta.url);
const SYNC_SPECS = new URL('../../../apps/sync/tests/e2e/', import.meta.url);

describe('the end-to-end run every app shares (E2E_CONFIG)', () => {
    it('runs the tests of tests/e2e one at a time, because each one launches the app', () => {
        expect(E2E_CONFIG.testDir).toBe('tests/e2e');
        expect(E2E_CONFIG.workers).toBe(1);
        expect(E2E_CONFIG.fullyParallel).toBe(false);
    });

    it('gives a whole flow more room than one assertion', () => {
        expect(E2E_CONFIG.timeout).toBeGreaterThan(E2E_CONFIG.expect.timeout);
    });

    it('spends at most one retry and three failures, and only where a runner bills by the minute', () => {
        expect(E2E_CONFIG.retries).toBe(process.env['CI'] === undefined ? 0 : 1);
        expect(E2E_CONFIG.maxFailures).toBe(process.env['CI'] === undefined ? 0 : 3);
    });

    it('runs every spec when no part is named, as a person on their own machine does', () => {
        expect(e2eConfigOf('sync', {})).toBe(E2E_CONFIG);
        expect(E2E_CONFIG).not.toHaveProperty('testMatch');
    });

    it('names the spec files of the part it is given, which together are all of them', () => {
        const parts = ['1/2', '2/2'].map(
            (part) => e2eConfigOf('async', { MANDOR_E2E_SHARD: part }, ASYNC_SPECS).testMatch,
        );

        expect(parts[0].length).toBeGreaterThan(0);
        expect(parts[1].length).toBeGreaterThan(0);
        expect(new Set([...parts[0], ...parts[1]]).size).toBe(parts[0].length + parts[1].length);
    });

    it('does not give one machine the heaviest file of both apps', () => {
        const env = { MANDOR_E2E_SHARD: '1/3' };
        const heaviest = 'script-memory.spec.ts';

        expect(e2eConfigOf('async', env, ASYNC_SPECS).testMatch).toContain(heaviest);
        expect(e2eConfigOf('sync', env, SYNC_SPECS).testMatch).not.toContain(heaviest);
        expect(e2eConfigOf('sync', { MANDOR_E2E_SHARD: '3/3' }, SYNC_SPECS).testMatch).toContain(
            heaviest,
        );
    });

    it('measures with one window and opens the rest three at a time, leaving no case out', () => {
        const free = e2eConfigOf('sync', { MANDOR_E2E_CASES: 'libre' });
        const measured = e2eConfigOf('sync', { MANDOR_E2E_CASES: 'medida' });

        expect(free.workers).toBe(3);
        expect(measured.workers).toBe(1);
        // What one group leaves out is what the other takes: the same tag, read both ways.
        expect(String(free.grepInvert)).toBe(String(measured.grep));
        expect(measured.grep.test('a case that reads the heap @sistema @medida')).toBe(true);
    });

    it('keeps the cases that lean on the system, and a part of the files with them', () => {
        const run = e2eConfigOf(
            'async',
            { MANDOR_E2E_CASES: 'sistema', MANDOR_E2E_SHARD: '1/2' },
            ASYNC_SPECS,
        );

        expect(run.grep.test('a case @sistema')).toBe(true);
        expect(run.grep.test('a case')).toBe(false);
        expect(run.workers).toBe(1);
        expect(run.testMatch.length).toBeGreaterThan(0);
    });

    it('runs every case when the group says so', () => {
        expect(e2eConfigOf('sync', { MANDOR_E2E_CASES: 'todos' })).toBe(E2E_CONFIG);
    });

    it.each(['lento', '', 'constructor'])('refuses a group of cases there is no %j of', (cases) => {
        expect(() => e2eConfigOf('sync', { MANDOR_E2E_CASES: cases })).toThrow(RangeError);
    });

    it('refuses a part that is not one', () => {
        expect(() => e2eConfigOf('async', { MANDOR_E2E_SHARD: '3/2' }, ASYNC_SPECS)).toThrow(
            RangeError,
        );
    });
});
