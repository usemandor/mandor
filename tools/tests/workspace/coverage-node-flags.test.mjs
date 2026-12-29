import { execFileSync } from 'node:child_process';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { coverageRunVariable } from '../../workspace/coverage-clock.mjs';
import { coverageNodeFlags } from '../../workspace/coverage-node-flags.mjs';

// A module of three small functions that call each other, as `resolvedPairs`, `linesTemplates` and
// `resolvedText` do in the runner. The probe wears them hot, snapshot after snapshot like a worker
// that runs file after file, and then calls them six times more: the last snapshot has to say six
// for each of the three, however hot they were. It runs in a Node of its own, started with the
// flags under test, because V8 flags belong to the process.
const PROBE = `
const inspector = require('node:inspector');
const vm = require('node:vm');

const session = new inspector.Session();
session.connect();

function post(method, params) {
    return new Promise((resolve, reject) => {
        session.post(method, params, (error, result) => (error ? reject(error) : resolve(result)));
    });
}

async function snapshot() {
    const { result } = await post('Profiler.takePreciseCoverage');
    const script = result.find((entry) => entry.url === 'probe-module.js');

    return Object.fromEntries(script.functions.map((fn) => [fn.functionName, fn.ranges[0].count]));
}

async function main() {
    await post('Profiler.enable');
    await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });

    const { resolvedPairs } = new vm.Script(
        'function resolvedText(values, key) { return values[key] ?? ""; }' +
            'function linesTemplates(lines, values) {' +
            '    const out = [];' +
            '    for (const line of lines) { out.push([line, resolvedText(values, line)]); }' +
            '    return out;' +
            '}' +
            'function resolvedPairs(lines, values) { return linesTemplates(lines, values); }' +
            '({ resolvedPairs });',
        { filename: 'probe-module.js' },
    ).runInThisContext();

    for (let file = 0; file < 600; file++) {
        for (let call = 0; call < 40; call++) {
            resolvedPairs(['a'], { a: 'x' });
        }

        await snapshot();
        await new Promise((resolve) => setImmediate(resolve));
    }

    for (let call = 0; call < 6; call++) {
        resolvedPairs(['a'], {});
    }

    process.stdout.write(JSON.stringify(await snapshot()));
}

main();
`;

/** What the projects the coverage run measures start their workers with. */
async function workerFlags() {
    vi.resetModules();

    const { default: config } = await import('../../../vitest.config.ts');

    return config.test.projects
        .filter(({ test }) => test.name.startsWith('node-core'))
        .map(({ test }) => test.execArgv);
}

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('the flags of the coverage run (coverageNodeFlags)', () => {
    /** A worker is a process of its own, and the runner hands it none of the flags it has. */
    it('reach every worker of the run that measures, and of no other', async () => {
        vi.stubEnv(coverageRunVariable, '1');
        await expect(workerFlags()).resolves.toEqual([coverageNodeFlags, coverageNodeFlags]);

        vi.stubEnv(coverageRunVariable, '');
        await expect(workerFlags()).resolves.toEqual([[], []]);
    });

    it('keep V8 counting every call of functions that have been hot for hundreds of files', () => {
        const counted = JSON.parse(
            execFileSync(process.execPath, [...coverageNodeFlags, '--eval', PROBE], {
                encoding: 'utf8',
            }),
        );

        expect(counted).toEqual({ resolvedText: 6, linesTemplates: 6, resolvedPairs: 6 });
    });
});
