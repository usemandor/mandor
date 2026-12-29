import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { SYSTEM_E2E } from '../../ci/reused-checks.mjs';

const { jobs } = parse(await readFile('.github/workflows/ci.yml', 'utf8'));

const CHECKOUT = {
    uses: expect.stringMatching(/^actions\/checkout@[0-9a-f]{40}$/u),
    with: { 'persist-credentials': false },
};

const SYSTEMS = ['windows', 'macos'];

/** What `gate` says of a run in which every job passed but one. */
function gateAnswer(job, result) {
    const step = jobs.gate.steps.find((each) => each.run !== undefined);
    const script = step.run.match(/^node -e "([\s\S]+)"\s*$/u)?.[1];
    const needs = Object.fromEntries(
        jobs.gate.needs.map((id) => [id, { result: id === job ? result : 'success', outputs: {} }]),
    );

    return spawnSync(process.execPath, ['-e', script], {
        env: { ...process.env, NEEDS: JSON.stringify(needs) },
        encoding: 'utf8',
    });
}

describe('the end-to-end of Linux, which opens every case', () => {
    const job = jobs['e2e-linux'];

    it('splits the specs of both apps between machines of their own', () => {
        const { shard } = job.strategy.matrix;

        expect(job['runs-on']).toBe('ubuntu-latest');
        // One part that fails leaves the others to finish: each says on its own what broke.
        expect(job.strategy).toEqual({ 'fail-fast': false, matrix: { shard } });
        expect(shard).toEqual(Array.from({ length: shard.length }, (_, index) => index + 1));
        expect(job.steps).toEqual([
            CHECKOUT,
            {
                uses: '$/.github/actions/e2e',
                with: { app: 'all', shard: `\${{ matrix.shard }}/${String(shard.length)}` },
            },
        ]);
    });
});

describe.each(SYSTEMS)('the end-to-end of %s, which opens what leans on it', (system) => {
    const job = jobs[`e2e-${system}`];

    it('opens both apps on one machine, only the cases tagged for the system', () => {
        expect(job['runs-on']).toBe(`${system}-latest`);
        expect(job).not.toHaveProperty('strategy');
        expect(job).not.toHaveProperty('continue-on-error');
        expect(job.steps).toEqual([
            CHECKOUT,
            { uses: '$/.github/actions/e2e', with: { app: 'all', cases: 'sistema' } },
        ]);
    });

    /** The reuse of an earlier proof reads the job by the name it reported: this is that name. */
    it('reports under the name the reuse of a proof reads', () => {
        expect(job.name).toBe(SYSTEM_E2E[system]);
    });
});

describe.each(['linux', ...SYSTEMS])('what the gate hears of the end-to-end of %s', (system) => {
    it.each([
        ['success', 0],
        ['skipped', 0],
        ['failure', 1],
        ['cancelled', 1],
    ])('answers the gate with %s by exit %i', (result, status) => {
        const run = gateAnswer(`e2e-${system}`, result);

        expect(jobs.gate.needs).toContain(`e2e-${system}`);
        expect(run.status, run.stderr).toBe(status);
        expect(run.stderr.includes(`e2e-${system}: ${result}`)).toBe(status !== 0);
    });
});

describe('what each system waits for before it opens its windows', () => {
    const ASKED =
        "(github.event_name == 'merge_group' || needs.build-linux.outputs.full == 'true')";

    it('opens Linux on the build alone, and only when the change reaches a window', () => {
        expect(jobs['e2e-linux'].needs).toBe('build-linux');
        expect(jobs['e2e-linux'].if).toBe("needs.build-linux.outputs.e2e == 'true'");
    });

    it('opens Windows and macOS on the build alone, behind the queue or the label', () => {
        for (const system of SYSTEMS) {
            expect(jobs[`e2e-${system}`].needs).toBe('build-linux');
            expect(jobs[`e2e-${system}`].if).toBe(
                `needs.build-linux.outputs.e2e-${system} == 'true' && ${ASKED}`,
            );
        }
    });
});
