import { readdirSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { E2E_CONFIG, e2eConfigOf } from '../../workspace/e2e-config.mjs';
import { DEFAULT_SECONDS, secondsOf } from '../../workspace/e2e-parts.mjs';

const ASYNC_SPECS = new URL('../../../apps/async/tests/e2e/', import.meta.url);
const SYNC_SPECS = new URL('../../../apps/sync/tests/e2e/', import.meta.url);

const PARTS = ['1/3', '2/3', '3/3'];

/** What each of three machines is given of a group, as `app/file` with its seconds. */
function machinesOf(cases) {
    return PARTS.map((part) =>
        ['async', 'sync'].flatMap((app) => {
            const env = { MANDOR_E2E_CASES: cases, MANDOR_E2E_SHARD: part };
            const timed = secondsOf(app, cases);

            return e2eConfigOf(app, env).testMatch.map((name) => ({
                file: `${app}/${name}`,
                seconds: timed[name] ?? DEFAULT_SECONDS,
            }));
        }),
    );
}

function measuredSpecs(app, specs) {
    return readdirSync(specs)
        .filter(
            (name) =>
                name.endsWith('.spec.ts') &&
                readFileSync(new URL(name, specs), 'utf8').includes('@medida'),
        )
        .map((name) => `${app}/${name}`);
}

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

    it('deals every spec file of both apps to one machine, and to one only', () => {
        const dealt = machinesOf('todos')
            .flat()
            .map(({ file }) => file);
        const specs = [
            ...readdirSync(ASYNC_SPECS).map((name) => `async/${name}`),
            ...readdirSync(SYNC_SPECS).map((name) => `sync/${name}`),
        ].filter((file) => file.endsWith('.spec.ts'));

        expect(dealt.toSorted()).toEqual(specs.toSorted());
    });

    it.each(['libre', 'medida'])(
        'gives no machine much more of the %s cases than another, both apps counted',
        (cases) => {
            const loads = machinesOf(cases).map((files) =>
                files.reduce((sum, { seconds }) => sum + seconds, 0),
            );
            const total = loads.reduce((sum, load) => sum + load, 0);

            expect(Math.max(...loads) - Math.min(...loads)).toBeLessThanOrEqual(total / 10);
        },
    );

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
        const run = e2eConfigOf('async', {
            MANDOR_E2E_CASES: 'sistema',
            MANDOR_E2E_SHARD: '1/2',
        });

        expect(run.grep.test('a case @sistema')).toBe(true);
        expect(run.grep.test('a case')).toBe(false);
        expect(run.workers).toBe(1);
        expect(run.testMatch.length).toBeGreaterThan(0);
    });

    it('deals only the files that measure when the measured cases run', () => {
        const dealt = machinesOf('medida')
            .flat()
            .map(({ file }) => file);
        const measured = [
            ...measuredSpecs('async', ASYNC_SPECS),
            ...measuredSpecs('sync', SYNC_SPECS),
        ];

        expect(measured.length).toBeGreaterThan(0);
        expect(dealt.toSorted()).toEqual(measured.toSorted());
    });

    it('runs every case when the group says so', () => {
        expect(e2eConfigOf('sync', { MANDOR_E2E_CASES: 'todos' })).toBe(E2E_CONFIG);
    });

    it.each(['lento', '', 'constructor'])('refuses a group of cases there is no %j of', (cases) => {
        expect(() => e2eConfigOf('sync', { MANDOR_E2E_CASES: cases })).toThrow(RangeError);
    });

    it('refuses a part that is not one', () => {
        expect(() => e2eConfigOf('async', { MANDOR_E2E_SHARD: '3/2' })).toThrow(RangeError);
    });
});
