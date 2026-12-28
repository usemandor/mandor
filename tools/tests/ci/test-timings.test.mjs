import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readRun, reportOf, slowestFiles, summarize } from '../../ci/test-timings.mjs';

const TIMINGS = join(import.meta.dirname, '..', '..', 'ci', 'test-timings.mjs');
const START = 1_700_000_000_000;

/** What the `json` reporter of Vitest writes for a run: one entry per file, with its tests' span. */
function report(files, { tests = 3 } = {}) {
    return {
        numTotalTests: tests,
        startTime: START,
        testResults: files.map(([name, from, to]) => ({
            name,
            startTime: START + from,
            endTime: START + to,
        })),
    };
}

const ROOT = join(tmpdir(), 'repo');

function inside(path) {
    return join(ROOT, path);
}

describe('what a run of tests reads off its report (readRun)', () => {
    it('names each file by its path in the repository and times its tests', () => {
        const run = readRun(
            'tests',
            report([
                [inside('packages/ui/tests/Button.test.tsx'), 1_000, 3_500],
                [inside('tools/tests/ci/verify.test.mjs'), 0, 400],
            ]),
            ROOT,
        );

        expect(run.files).toEqual([
            { project: 'tests', path: 'packages/ui/tests/Button.test.tsx', milliseconds: 2_500 },
            { project: 'tests', path: 'tools/tests/ci/verify.test.mjs', milliseconds: 400 },
        ]);
    });

    it('keeps a path outside the repository whole, whichever way its separators lean', () => {
        const run = readRun('tests', report([['C:\\elsewhere\\a.test.ts', 0, 100]]), ROOT);

        expect(run.files[0]?.path).toBe('C:/elsewhere/a.test.ts');
    });

    /** The wall is what the run waited for: from its start to the last test that ended. */
    it('counts its files, its tests and the wall of the run', () => {
        const run = readRun(
            'coverage',
            report(
                [
                    [inside('a.test.ts'), 2_000, 6_000],
                    [inside('b.test.ts'), 1_000, 9_000],
                ],
                { tests: 12 },
            ),
            ROOT,
        );

        expect(run).toMatchObject({ label: 'coverage', tests: 12, wall: 9_000, sum: 12_000 });
    });

    it('reads a run with no file as an empty one', () => {
        expect(readRun('empty', report([], { tests: 0 }), ROOT)).toEqual({
            label: 'empty',
            files: [],
            tests: 0,
            wall: 0,
            sum: 0,
        });
    });

    /** A file whose tests never started has no span to speak of; it must not subtract time. */
    it('never counts a negative span', () => {
        const run = readRun('tests', report([[inside('a.test.ts'), 5_000, 4_000]]), ROOT);

        expect(run.files[0]?.milliseconds).toBe(0);
    });
});

describe('which files of the runs were the slowest (slowestFiles)', () => {
    const files = Array.from({ length: 20 }, (_, index) => ({
        project: index % 2 === 0 ? 'dom' : 'node',
        path: `f${String(index).padStart(2, '0')}.test.ts`,
        milliseconds: index * 100,
    }));

    it('takes the fifteen slowest of every run together, the slowest first', () => {
        const slowest = slowestFiles([{ files: files.slice(0, 10) }, { files: files.slice(10) }]);

        expect(slowest).toHaveLength(15);
        expect(slowest[0]?.path).toBe('f19.test.ts');
        expect(slowest.at(-1)?.path).toBe('f05.test.ts');
    });

    it('breaks a tie by path, so the same runs always give the same table', () => {
        const slowest = slowestFiles([
            {
                files: [
                    { project: 'a', path: 'z.test.ts', milliseconds: 100 },
                    { project: 'a', path: 'b.test.ts', milliseconds: 100 },
                ],
            },
        ]);

        expect(slowest.map((file) => file.path)).toEqual(['b.test.ts', 'z.test.ts']);
    });
});

describe('the tables a reader sees (summarize)', () => {
    const runs = [
        readRun(
            'tests',
            report(
                [
                    [inside('packages/shell/tests/GroupGridDrag.test.tsx'), 0, 24_500],
                    [inside('packages/ui/tests/Button.test.tsx'), 0, 1_250],
                ],
                { tests: 40 },
            ),
            ROOT,
        ),
        readRun('coverage', report([[inside('packages/vars/tests/a.test.ts'), 0, 3_000]]), ROOT),
    ];

    it('lists the slowest files with their run and their seconds', () => {
        const table = summarize(runs);

        expect(table).toContain('| Project | File | Seconds |');
        expect(table).toContain('| tests | `packages/shell/tests/GroupGridDrag.test.tsx` | 24.5 |');
        expect(table).toContain('| coverage | `packages/vars/tests/a.test.ts` | 3.0 |');
        expect(table.indexOf('GroupGridDrag')).toBeLessThan(table.indexOf('a.test.ts'));
    });

    it('totals each run: its files, its tests, the wall and the sum of its files', () => {
        const table = summarize(runs);

        expect(table).toContain('| Project | Files | Tests | Wall (s) | Sum of files (s) |');
        expect(table).toContain('| tests | 2 | 40 | 24.5 | 25.8 |');
        expect(table).toContain('| coverage | 1 | 3 | 3.0 | 3.0 |');
    });
});

describe('reading the reports of a run from disk (reportOf)', () => {
    let directory = '';

    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), 'mandor-timings-'));
    });

    afterEach(async () => {
        await rm(directory, { recursive: true, maxRetries: 10, force: true });
    });

    /** The name of the report is the name of the run: `.vitest/tests.json` is the run `tests`. */
    it('calls each run by the name of its report', async () => {
        const path = join(directory, 'tests-2.json');

        await writeFile(path, JSON.stringify(report([[join(directory, 'a.test.ts'), 0, 1_000]])));

        expect(reportOf([path], directory)).toContain('| tests-2 | `a.test.ts` | 1.0 |');
    });

    it('names the report it cannot read and the reason', () => {
        expect(() => reportOf([join(directory, 'absent.json')], directory)).toThrow(
            /absent\.json.*ENOENT/u,
        );
    });

    it('names the report that is not JSON', async () => {
        const path = join(directory, 'broken.json');

        await writeFile(path, '{ not json');

        expect(() => reportOf([path], directory)).toThrow(/broken\.json/u);
    });

    /** No report named is no run: silence would read as a run that took no time. */
    it('refuses to summarise no report at all', () => {
        expect(() => reportOf([], directory)).toThrow('names no report');
    });
});

describe('the command that writes the tables (test-timings.mjs)', () => {
    let directory = '';

    beforeEach(async () => {
        directory = await mkdtemp(join(tmpdir(), 'mandor-timings-'));
        await writeFile(
            join(directory, 'tests.json'),
            JSON.stringify(report([[join(directory, 'a.test.ts'), 0, 2_000]])),
        );
    });

    afterEach(async () => {
        await rm(directory, { recursive: true, maxRetries: 10, force: true });
    });

    function run(args, env = {}) {
        const inherited = Object.fromEntries(
            Object.entries(process.env).filter(([key]) => key !== 'GITHUB_STEP_SUMMARY'),
        );

        return spawnSync(process.execPath, [TIMINGS, ...args], {
            cwd: directory,
            env: { ...inherited, ...env },
            encoding: 'utf8',
        });
    }

    it('writes to the summary of the step when the run has one', async () => {
        const summary = join(directory, 'summary.md');
        const result = run(['tests.json'], { GITHUB_STEP_SUMMARY: summary });

        expect(result.status, result.stderr).toBe(0);
        expect(result.stdout).toBe('');
        expect(await readFile(summary, 'utf8')).toContain('| tests | `a.test.ts` | 2.0 |');
    });

    it('writes to the output when there is no summary', () => {
        const result = run(['tests.json']);

        expect(result.status, result.stderr).toBe(0);
        expect(result.stdout).toContain('| tests | `a.test.ts` | 2.0 |');
    });

    it('fails, naming the report, when one cannot be read', () => {
        const result = run(['tests.json', 'absent.json']);

        expect(result.status).toBe(1);
        expect(result.stderr).toContain('absent.json');
    });

    /** An unmatched glob reaches the command as the pattern itself. */
    it('fails when the pattern of the reports matched nothing', () => {
        const result = run(['.vitest/*.json']);

        expect(result.status).toBe(1);
        expect(result.stderr).toContain('.vitest/*.json');
    });
});
