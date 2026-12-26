#!/usr/bin/env node
/**
 * The types of the whole monorepo: the root config and the `tsconfig.json` of every package and
 * app, each checked on its own, as many at once as the cores and the memory hold.
 *
 * The check runs on the native compiler (TypeScript 7, installed as `typescript-native`): the
 * same language, a fraction of the time, and the time is what a runner bills. The linter still
 * reads the code through TypeScript 6, the one `typescript` names, because its type-aware rules
 * need the compiler API that the native one does not offer yet.
 *
 * Usage: `npm run typecheck`.
 */

import { execFile } from 'node:child_process';
import { globSync } from 'node:fs';
import { availableParallelism, totalmem } from 'node:os';
import { promisify } from 'node:util';

import { poolSize, runPool, valuesOf } from './workspace/worker-pool.mjs';

const run = promisify(execFile);

const TSC = 'node_modules/typescript-native/bin/tsc';

/** What the heaviest project, an app, grows to: its types and everything the process adds. */
const PROJECT_BYTES = 2.5 * 1024 ** 3;

const projects = [
    'tsconfig.json',
    ...globSync(['packages/*/tsconfig.json', 'apps/*/tsconfig.json'])
        .map((file) => file.replaceAll('\\', '/'))
        .sort(),
];

/** @returns {Promise<string | null>} what the compiler said about a failing project, or null */
async function check(project) {
    try {
        await run(process.execPath, [TSC, '--noEmit', '--pretty', 'false', '-p', project], {
            maxBuffer: 64 * 1024 * 1024,
        });

        return null;
    } catch (error) {
        const said = `${String(error.stdout ?? '')}${String(error.stderr ?? '')}`;

        // A compiler the system stops, most often for its memory, dies without a word.
        return `${project}\n${said === '' ? `the compiler said nothing: ${String(error.signal ?? error.code)}` : said}`;
    }
}

async function checkAll() {
    // A container is given less than the machine holds, and says how much.
    const memory = Math.min(totalmem(), process.constrainedMemory() || Infinity);
    const size = poolSize({ cores: availableParallelism(), memory, each: PROJECT_BYTES });
    const results = await runPool(
        projects.map((project) => () => check(project)),
        size,
    );

    return valuesOf(results).filter((failure) => failure !== null);
}

const failures = await checkAll();

if (failures.length > 0) {
    console.error(failures.join('\n'));
    console.error(`typecheck: ${String(failures.length)} of ${String(projects.length)} failed.`);
    process.exit(1);
}

console.log(`typecheck: ${String(projects.length)} projects clean.`);
