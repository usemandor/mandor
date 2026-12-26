import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const workflow = parse(await readFile(join(ROOT, '.github/workflows/ci.yml'), 'utf8'));

describe('the check main requires of the workflow that gates a change (gate)', () => {
    /**
     * The one check `main` waits for. A job added, renamed or split is covered by `needs`, and a
     * job its own condition skipped passes.
     */
    it('answers with a gate that waits for every other job and always runs', () => {
        const gate = workflow.jobs.gate;

        expect(gate.name).toBe('gate');
        expect(gate.if).toBe('always()');
        expect(gate['runs-on']).toBe('ubuntu-latest');
        expect([...gate.needs].sort()).toEqual(
            Object.keys(workflow.jobs)
                .filter((id) => id !== 'gate')
                .sort(),
        );
        expect(gate).not.toHaveProperty('continue-on-error');
    });

    /** `needs` holds what a job wrote: it reaches the script as data and never as part of it. */
    it.each([
        ['everything passed', { a: 'success', b: 'success' }, 0, ''],
        ['a job its condition skipped', { a: 'success', b: 'skipped' }, 0, ''],
        ['a failed job', { a: 'success', 'e2e-windows': 'failure' }, 1, 'e2e-windows: failure'],
        ['a cancelled job', { a: 'cancelled', b: 'success' }, 1, 'a: cancelled'],
        ['a job no machine took', { a: 'success', b: 'abandoned' }, 1, 'b: abandoned'],
        ['a result GitHub has yet to invent', { a: 'success', b: 'lost' }, 1, 'b: lost'],
        ['a job that says nothing', { a: 'success', b: undefined }, 1, 'b: undefined'],
    ])(
        'answers for %s, and passes only when every job passed or was skipped',
        (_, results, status, named) => {
            const step = workflow.jobs.gate.steps.find((each) => each.run !== undefined);
            const script = step.run.match(/^node -e "([\s\S]+)"\s*$/u)?.[1];
            const needs = Object.fromEntries(
                Object.entries(results).map(([id, result]) => [id, { result, outputs: {} }]),
            );

            expect(script).toBeTypeOf('string');
            expect(step.run).not.toContain('${{');
            expect(step.env).toEqual({ NEEDS: '${{ toJSON(needs) }}' });

            const run = spawnSync(process.execPath, ['-e', script], {
                env: { ...process.env, NEEDS: JSON.stringify(needs) },
                encoding: 'utf8',
            });

            expect(run.status, run.stderr).toBe(status);
            expect(run.stderr).toContain(named);
        },
    );
});
