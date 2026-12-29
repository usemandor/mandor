import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { CASE_GROUPS } from '../../workspace/e2e-config.mjs';

const action = parse(await readFile('.github/actions/e2e/action.yml', 'utf8'));
const steps = action.runs.steps;
const runs = steps.map((step) => step.run ?? '').join('\n');

/** The steps that open an app, one for each. */
const opening = steps.filter((step) => step.run?.includes('npm run e2e -w'));

/** The step that refuses a selection the commands below would not run, and what it is told. */
function validate(env) {
    const validation = steps.find((step) => step.env?.MANDOR_E2E_APP !== undefined);
    const script = validation.run.match(/^node -e "([\s\S]+)"\s*$/u)?.[1];

    return spawnSync(process.execPath, ['-e', script], {
        env: {
            ...process.env,
            MANDOR_E2E_APP: 'async',
            MANDOR_E2E_ASKED: 'all',
            MANDOR_E2E_SHARD: '1/1',
            ...env,
        },
        encoding: 'utf8',
    });
}

describe('the apps, the part and the cases selected by the shared e2e action', () => {
    it('opens the app it is given, or both one after the other, with a literal command each', () => {
        expect(action.inputs.app).not.toHaveProperty('default');
        expect(action.inputs.shard.default).toBe('1/1');
        expect(action.inputs.cases.default).toBe('all');
        expect(opening.map((step) => step.if)).toEqual([
            "inputs.app != 'sync'",
            "inputs.app != 'async'",
        ]);

        for (const [index, app] of ['async', 'sync'].entries()) {
            expect(opening[index].run).toContain(
                `npm run e2e -w apps/${app} -- --pass-with-no-tests\n`,
            );
            expect(opening[index]).not.toHaveProperty('continue-on-error');
        }
    });

    /** Linux opens every case in two runs; the others, in one with every case or the tagged ones. */
    it('runs a group of cases at a time, under a display on Linux alone', () => {
        const groups =
            "${{ inputs.cases == 'sistema' && 'sistema' || (runner.os == 'Linux' && 'libre medida' || 'todos') }}";

        for (const step of opening) {
            expect(step.env).toEqual({
                MANDOR_E2E_SHARD: '${{ inputs.shard }}',
                MANDOR_E2E_GROUPS: groups,
            });
            expect(step.run).toContain(
                'if [ "$RUNNER_OS" = Linux ]; then display=(xvfb-run -a); fi',
            );
            expect(step.run).toContain('for group in $MANDOR_E2E_GROUPS; do');
            expect(step.run).toContain('MANDOR_E2E_CASES="$group" "${display[@]}" npm run');
        }
    });

    /** Every name the action loops over is a group the config of the apps knows. */
    it('names only groups of cases that exist', () => {
        for (const name of ['libre', 'medida', 'todos', 'sistema']) {
            expect(CASE_GROUPS).toHaveProperty(name);
        }
    });

    /** The part is the files `e2e-parts.mjs` deals to it: Playwright's own cut by tests would cut it again. */
    it('does not cut the part again with the --shard of Playwright', () => {
        expect(runs).not.toContain('--shard');
    });

    /** Invalid selection must fail before it can skip every test and leave a green action. */
    it.each([
        ['async', true],
        ['sync', true],
        ['both', false],
        ['unknown', false],
        ['', false],
        ["'; process.exit(0); //", false],
        ['all', true],
    ])('validates the selected app %j without interpolating it into code', (app, valid) => {
        const validation = steps.find((step) => step.env?.MANDOR_E2E_APP !== undefined);
        const result = validate({ MANDOR_E2E_APP: app });

        expect(validation.env.MANDOR_E2E_APP).toBe('${{ inputs.app }}');
        expect(validation).not.toHaveProperty('if');
        expect(validation).not.toHaveProperty('continue-on-error');
        expect(validation.run).not.toContain('${{');
        expect(result.status, result.stderr).toBe(valid ? 0 : 1);
        expect(steps.indexOf(validation)).toBeLessThan(
            steps.findIndex((step) => step.run?.startsWith('npm ci')),
        );
    });

    it.each([
        ['all', true],
        ['sistema', true],
        ['medida', false],
        ['', false],
    ])('validates the selected cases %j without interpolating them into code', (cases, valid) => {
        const validation = steps.find((step) => step.env?.MANDOR_E2E_APP !== undefined);
        const result = validate({ MANDOR_E2E_ASKED: cases });

        expect(validation.env.MANDOR_E2E_ASKED).toBe('${{ inputs.cases }}');
        expect(result.status, result.stderr).toBe(valid ? 0 : 1);
    });

    /** A part that Playwright would refuse, or read as another one, must fail before it installs. */
    it.each([
        ['1/1', true],
        ['1/2', true],
        ['2/2', true],
        ['10/12', true],
        ['', false],
        ['1', false],
        ['0/2', false],
        ['3/2', false],
        ['1/0', false],
        ['01/2', false],
        ['1e0/2', false],
        ['1/2/3', false],
        ['a/b', false],
        ['1/2; echo hi', false],
    ])('validates the selected part %j without interpolating it into code', (shard, valid) => {
        const validation = steps.find((step) => step.env?.MANDOR_E2E_APP !== undefined);
        const result = validate({ MANDOR_E2E_SHARD: shard });

        expect(validation.env.MANDOR_E2E_SHARD).toBe('${{ inputs.shard }}');
        expect(result.status, result.stderr).toBe(valid ? 0 : 1);
    });

    it('downloads the shared build instead of making another one', () => {
        const download = steps.find((step) => step.uses?.startsWith('actions/download-artifact'));

        expect(download.with).toEqual({ name: 'build', path: 'apps' });
        expect(runs).not.toContain('test:e2e');
        expect(runs).not.toContain('npm run build');
    });

    /** Both workspaces install the same Electron; their lifecycle scripts must be serialized. */
    it('installs Electron once and prints the context of a failure', () => {
        const installs = steps.filter((step) => step.run?.startsWith('npm ci'));
        const report = steps.find((step) => step.if === 'failure()');

        expect(installs.map((step) => step.run)).toEqual(['npm ci --foreground-scripts']);
        expect(report.run).toContain('error-context.md');
    });

    /**
     * The install downloads Electron, some hundred megabytes, on every runner of every run. It
     * reads the folder it keeps its downloads in from `electron_config_cache`, so the folder of
     * the cache and the one the install reads are one: the parts of an app on a system share it.
     */
    it('keeps the Electron the install downloads, per system and per lockfile', () => {
        const cache = steps.find((step) => step.uses?.startsWith('actions/cache@'));
        const install = steps.find((step) => step.run?.startsWith('npm ci'));

        expect(cache.with.path).toBe('${{ runner.temp }}/electron');
        expect(cache.with.key).toBe(
            "electron-${{ runner.os }}-${{ hashFiles('package-lock.json') }}",
        );
        expect(install.env).toEqual({ electron_config_cache: cache.with.path });
        expect(steps.indexOf(cache)).toBeLessThan(steps.indexOf(install));
    });
});
