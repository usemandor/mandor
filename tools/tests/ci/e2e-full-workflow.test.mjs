import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const workflow = parse(await readFile('.github/workflows/e2e-full.yml', 'utf8'));
const { jobs } = workflow;

const SYSTEMS = ['ubuntu', 'windows', 'macos'];

/** The parts one system is split into, in the order the matrix names them. */
function partsOf(system) {
    return jobs.e2e.strategy.matrix.include
        .filter((entry) => entry.system === system)
        .map((entry) => entry.shard);
}

describe('the whole end-to-end suite', () => {
    it('runs weekly, by hand and when another workflow calls it with a commit', () => {
        expect(Object.keys(workflow.on)).toEqual([
            'workflow_call',
            'workflow_dispatch',
            'schedule',
        ]);
        expect(workflow.on.workflow_call.inputs.ref).toMatchObject({ type: 'string', default: '' });
        expect(workflow.on.schedule).toEqual([{ cron: expect.stringMatching(/ \* \* 1$/u) }]);
    });

    it('opens every case of both apps on the three systems, each part exactly once', () => {
        const opened = jobs.e2e.steps.at(-1);

        // No `cases`: the action opens all of them when it is not told otherwise.
        expect(opened).toEqual({
            uses: '$/.github/actions/e2e',
            with: { app: 'all', shard: '${{ matrix.shard }}' },
        });

        for (const system of SYSTEMS) {
            const parts = partsOf(system);

            expect(parts).toEqual(parts.map((_, index) => `${index + 1}/${parts.length}`));
            expect(parts.length).toBeGreaterThan(0);
        }

        expect(jobs.e2e.strategy.matrix.include).toHaveLength(
            SYSTEMS.reduce((total, system) => total + partsOf(system).length, 0),
        );
    });

    it('lets no part hide the failure of another, nor its own', () => {
        expect(jobs.e2e.strategy['fail-fast']).toBe(false);
        expect(jobs.e2e).not.toHaveProperty('continue-on-error');
        expect(jobs.e2e).not.toHaveProperty('if');
        expect(jobs.e2e.needs).toBe('build');
    });
});
