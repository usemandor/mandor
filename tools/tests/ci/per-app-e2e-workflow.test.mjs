import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { APPS, SHARDS, jobName, shardsOf } from '../../ci/e2e-shards.mjs';

const { jobs } = parse(await readFile('.github/workflows/ci.yml', 'utf8'));

/**
 * One job per system, each a matrix of the parts the scope listed: an app on its own runner, so
 * Windows keeps the focus and the clipboard of each app apart, and a hosted Mac runs half an app
 * inside the ceiling. The runner of Linux is `ubuntu-latest`, and its job `e2e-linux`. The Macs
 * are asked for two at a time: GitHub cancels a job that none took in fifteen minutes.
 */
const SYSTEMS = [
    ['linux', 'ubuntu', {}],
    ['windows', 'windows', {}],
    ['macos', 'macos', { 'max-parallel': 2 }],
];

/** What the job reports under for one entry of its matrix, as GitHub renders the name. */
function rendered(name, { app, shard }) {
    return name.replaceAll('${{ matrix.app }}', app).replaceAll('${{ matrix.shard }}', `${shard}`);
}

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

describe.each(SYSTEMS)('the %s end-to-end, split by app and by part', (id, runner, turns) => {
    const job = jobs[`e2e-${id}`];

    it('gives each part of each app a runner of its own, from the list the scope wrote', () => {
        expect(job['runs-on']).toBe(`${runner}-latest`);
        expect(job).not.toHaveProperty('continue-on-error');
        // One part that fails leaves the others to finish: each says on its own what broke.
        expect(job.strategy).toEqual({
            'fail-fast': false,
            ...turns,
            matrix: { include: `\${{ fromJSON(needs.build-linux.outputs.e2e-${id}) }}` },
        });
        expect(job.steps).toEqual([
            {
                uses: expect.stringMatching(/^actions\/checkout@[0-9a-f]{40}$/u),
                with: { 'persist-credentials': false },
            },
            {
                uses: '$/.github/actions/e2e',
                with: { app: '${{ matrix.app }}', shard: `\${{ matrix.shard }}/${SHARDS}` },
            },
        ]);
    });

    /** The reuse of an earlier proof reads each part by the name it reported: this is that name. */
    it('reports every part under the name the reuse of a proof reads', () => {
        for (const part of shardsOf(APPS)) {
            expect(rendered(job.name, part)).toBe(jobName(part.app, part.shard, runner));
        }
    });

    /** No aggregator in the middle: `gate` reads the matrix, and a job left out counts as passed. */
    it('leaves the result to the gate, with no job of its own for an app', () => {
        expect(jobs.gate.needs).toContain(`e2e-${id}`);

        for (const app of APPS) {
            expect(jobs).not.toHaveProperty(`e2e-${id}-${app}`);
        }
    });

    it.each([
        ['success', 0],
        ['skipped', 0],
        ['failure', 1],
        ['cancelled', 1],
    ])('answers the gate with %s from any part by exit %i', (result, status) => {
        const run = gateAnswer(`e2e-${id}`, result);

        expect(run.status, run.stderr).toBe(status);
        expect(run.stderr.includes(`e2e-${id}: ${result}`)).toBe(status !== 0);
    });
});

describe('what each system waits for before it opens its windows', () => {
    const ASKED =
        "(github.event_name == 'merge_group' || needs.build-linux.outputs.full == 'true')";

    it('opens Linux on the build alone, and only when the scope listed a part', () => {
        expect(jobs['e2e-linux'].needs).toBe('build-linux');
        expect(jobs['e2e-linux'].if).toBe("needs.build-linux.outputs.e2e-linux != '[]'");
    });

    /** A matrix with no entry is an error of the workflow: the condition skips the job before it. */
    it('keeps Windows and macOS behind the Linux jobs, and behind the queue or the label', () => {
        for (const id of ['windows', 'macos']) {
            expect(jobs[`e2e-${id}`].needs).toEqual([
                'build-linux',
                'checks-linux',
                'tests-linux',
                'coverage-linux',
            ]);
            expect(jobs[`e2e-${id}`].if).toBe(
                `needs.build-linux.outputs.e2e-${id} != '[]' && ${ASKED}`,
            );
        }
    });
});
