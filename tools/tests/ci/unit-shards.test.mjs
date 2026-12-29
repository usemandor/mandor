import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { WINDOWS_VERIFY } from '../../ci/reused-checks.mjs';

const ROOT = join(import.meta.dirname, '..', '..', '..');

function read(path) {
    return readFile(join(ROOT, path), 'utf8');
}

const workflow = parse(await read('.github/workflows/ci.yml'));
const { scripts } = JSON.parse(await read('package.json'));

/** The number of the part, as the workflow writes it for the matrix to fill in. */
const PART = '${{ matrix.shard }}';

/** What a part or a report adds to a vitest command, which `npm run test` does not carry. */
const ADDED = ['--shard', '--reporter', '--outputFile.json'];

/** The command as `npm run` writes it, without its quotes, its `npx` or what a part adds. */
function plain(command) {
    return command
        .replaceAll(PART, 'n')
        .replaceAll("'", '')
        .split(' ')
        .filter((word) => word !== 'npx' && !ADDED.some((flag) => word.startsWith(`${flag}=`)))
        .join(' ');
}

function command(job, start) {
    const found = job.steps.find((step) => step.run?.startsWith(start));

    if (found === undefined) {
        throw new Error(`no step runs ${start}`);
    }

    return found.run;
}

/** The parts a job lists in its matrix and the number of parts its command says there are. */
function parts(job, run) {
    const [, total] = run
        .replaceAll(PART, 'n')
        .split(' ')
        .find((word) => word.startsWith('--shard='))
        .slice('--shard='.length)
        .split('/');

    return { listed: job.strategy.matrix.shard, total: Number(total) };
}

describe('the unit tests the hosted workflow runs in parts', () => {
    const first = scripts['test:unit'];
    const second = scripts['test:coverage'];

    it('is all that `npm test` runs, one behind the other', () => {
        expect(scripts.test).toBe('npm run test:unit && npm run test:coverage');
    });

    /**
     * `npm run test` runs two things: the unit projects, then the coverage of the pure core. The
     * hosted run splits the first among machines and keeps the second whole, and what the parts
     * run is that first command with a part named, so a project added to one is added to both.
     */
    it('runs the first half of `npm test` in parts that name every part there is', () => {
        const job = workflow.jobs['tests-linux'];
        const run = command(job, 'npx vitest run');
        const { listed, total } = parts(job, run);

        expect(plain(run)).toBe(first);
        expect(run).toContain(`--shard=${PART}/${String(total)}`);
        expect(listed).toEqual(Array.from({ length: total }, (_, index) => index + 1));
        expect(job.name).toBe(`tests ${PART}/${String(total)} (ubuntu-latest)`);
    });

    /** A part measures only the files it ran, and a threshold of the whole core fails on each. */
    it('measures coverage whole, with the entry that starts Node with its own flags', async () => {
        const job = workflow.jobs['coverage-linux'];
        const run = command(job, 'node tools/coverage.mjs');

        expect(plain(run)).toBe(second);
        expect(run).not.toContain('--shard');
        expect(job).not.toHaveProperty('strategy');
        expect(await read('tools/coverage.mjs')).toContain("'--project=node-core*'");
    });

    /** Windows repeats the node projects of what can behave differently there, in two parts. */
    it('runs on Windows the folders that touch the system, in the parts its check is proven by', () => {
        const job = workflow.jobs['verify-windows'];
        const run = command(job, 'npx vitest run');
        const { listed, total } = parts(job, run);

        expect(plain(run)).toBe(`${scripts['test:node']} $(node tools/ci/windows-tests.mjs)`);
        expect(job.steps.find((step) => step.run === run).shell).toBe('bash');
        expect(listed).toEqual(Array.from({ length: total }, (_, index) => index + 1));
        expect(listed.map((shard) => job.name.replace(PART, String(shard)))).toEqual(
            WINDOWS_VERIFY,
        );
    });

    /** The tables of timings read every report of the job; two reports of one job must not meet. */
    it.each([
        ['tests-linux', 'npx vitest run', '.vitest/tests.json'],
        ['coverage-linux', 'node tools/coverage.mjs', '.vitest/coverage.json'],
    ])('writes the report of %s with the log reporter beside it', (id, start, file) => {
        const run = command(workflow.jobs[id], start);

        expect(run).toContain(' --reporter=default --reporter=json ');
        expect(run.split(' ').filter((word) => word.startsWith('--outputFile.json='))).toEqual([
            `--outputFile.json=${file}`,
        ]);
    });
});
