#!/usr/bin/env node
/**
 * The lint of the whole tree, one workspace at a time.
 *
 * The rules read types, so ESLint builds the TypeScript program of every file it lints and keeps
 * it until it exits. One `eslint .` over the monorepo holds all of them at once and outgrew the
 * heap a hosted runner gives Node. A process per workspace holds only its own program and the
 * sources it imports, and hands the memory back when it ends, so the peak follows the largest
 * workspace instead of the size of the tree.
 *
 * Several processes run at once, as many as the cores allow and as the memory holds what each was
 * measured to grow to; the heap of `workspace/lint-heap.mjs` is only their ceiling. What each said
 * is printed whole and in order once all have ended, so the output of two never mixes.
 *
 * Every workspace is linted even after one fails, so a run reports every problem it finds; the
 * exit code says whether any did. Arguments after `--` reach every run (`npm run lint -- --fix`).
 */

import { execFile } from 'node:child_process';
import { globSync } from 'node:fs';
import { availableParallelism, totalmem } from 'node:os';
import { dirname } from 'node:path';
import { promisify } from 'node:util';

import { LINT_NODE_FLAGS } from './workspace/lint-heap.mjs';
import { runWithin, valuesOf } from './workspace/worker-pool.mjs';

const run = promisify(execFile);

const ESLINT = 'node_modules/eslint/bin/eslint.js';

const workspaces = globSync(['packages/*/package.json', 'apps/*/package.json'])
    .map((manifest) => dirname(manifest).replaceAll('\\', '/'))
    .sort();

/** What no workspace owns: the tools and the files at the root. */
const rest = ['.', '--ignore-pattern', 'packages/**', '--ignore-pattern', 'apps/**'];
const targets = [...workspaces.map((workspace) => [workspace]), rest];
const extra = process.argv.slice(2);

/** The memory the process may use: the machine's, or the container's when one limits it (0 if none). */
const memory = Math.min(totalmem(), process.constrainedMemory() || Infinity);

const GIB = 1024 ** 3;

/** Left for what runs beside the lint: the other checks of `verify`, and the system. */
const SPARE_BYTES = GIB;

/** What a run was measured to grow to, with room over it, where it is more than the usual. */
const RUN_BYTES = {
    'apps/async': 3 * GIB,
    'apps/cli': 2.25 * GIB,
    'apps/sync': 3 * GIB,
    'packages/host': 2.25 * GIB,
};
const USUAL_BYTES = 1.5 * GIB;

/** As many runs as cores, within the memory. */
const limits = { size: availableParallelism(), budget: memory - SPARE_BYTES };

/** @returns {Promise<{ name: string, ok: boolean, output: string, seconds: number }>} what one run said */
async function lint(target) {
    const name = target[0] === '.' ? 'the root and tools' : target[0];
    const started = performance.now();
    const seconds = () => (performance.now() - started) / 1000;

    try {
        const { stdout, stderr } = await run(
            process.execPath,
            [...LINT_NODE_FLAGS, ESLINT, '--no-error-on-unmatched-pattern', ...extra, ...target],
            { maxBuffer: 64 * 1024 * 1024 },
        );

        return { name, ok: true, output: `${stdout}${stderr}`, seconds: seconds() };
    } catch (error) {
        return {
            name,
            ok: false,
            output: `${String(error.stdout ?? '')}${String(error.stderr ?? '')}`,
            seconds: seconds(),
        };
    }
}

const runs = valuesOf(
    await runWithin(
        targets.map((target) => ({
            bytes: RUN_BYTES[target[0]] ?? USUAL_BYTES,
            run: () => lint(target),
        })),
        limits,
    ),
);

for (const { output } of runs) {
    process.stdout.write(output);
}

const failed = runs.filter((result) => !result.ok).map((result) => result.name);

if (failed.length > 0) {
    console.error(`lint: problems in ${failed.join(', ')}.`);
    process.exit(1);
}

// What the slowest run took is what a run of more machines cannot go below: the number to read
// before deciding that another core, or another cut of the workspaces, would shorten the lint.
const slowest = runs.reduce((most, result) => (result.seconds > most.seconds ? result : most));

console.log(
    `lint: ${String(targets.length)} runs, no problem; ` +
        `the slowest, ${slowest.name}, took ${slowest.seconds.toFixed(0)} s.`,
);
