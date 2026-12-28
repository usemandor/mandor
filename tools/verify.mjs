import { spawn } from 'node:child_process';
import { appendFileSync, realpathSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const CHECKS = [
    ['format:check'],
    ['tokens', '--', '--check'],
    ['icons', '--', '--check'],
    ['i18n', '--', '--check'],
    ['design'],
    ['guards'],
    ['plans'],
    ['lint'],
    ['depcruise'],
    ['unused'],
    ['duplicates'],
    ['typecheck'],
];
const TESTS = [['test:unit'], ['test:coverage']];
const BUILD = [['build']];
const SCOPES = {
    all: [...CHECKS, ...TESTS, ...BUILD],
    checks: CHECKS,
    tests: TESTS,
    build: BUILD,
    'tests-build': [...TESTS, ...BUILD],
};

/** @typedef {{ name: string; args: string[] }} Step */
/**
 * `summaryFile` is where the table of the blocks goes when the run keeps one: the summary of the
 * step in GitHub Actions. Only `main` reads it from the environment, so a test of this module
 * never writes into the summary of the run that is running it.
 * @typedef {{ cwd?: string; log?: (line: string) => unknown; heartbeatMs?: number; summaryFile?: string }} Options
 */

function secondsSince(started) {
    return (performance.now() - started) / 1_000;
}

function elapsed(started) {
    return `${secondsSince(started).toFixed(1)}s`;
}

function childExit(args, cwd) {
    return new Promise((resolveExit, reject) => {
        const child = spawn(process.execPath, args, { cwd, stdio: 'inherit' });

        child.once('error', reject);
        child.once('close', (code) => resolveExit(code ?? 1));
    });
}

async function runBlock(step, { cwd, log, heartbeatMs }) {
    const started = performance.now();

    log(`[verify] start ${step.name}`);

    const heartbeat = setInterval(() => {
        log(`[verify] running ${step.name} (${elapsed(started)})`);
    }, heartbeatMs);

    try {
        const code = await childExit(step.args, cwd);
        const status = code === 0 ? 'done' : 'failed';
        const result = code === 0 ? elapsed(started) : `exit ${String(code)}; ${elapsed(started)}`;

        log(`[verify] ${status} ${step.name} (${result})`);

        return {
            code,
            outcome: code === 0 ? 'done' : `failed (exit ${String(code)})`,
            seconds: secondsSince(started).toFixed(1),
        };
    } catch (error) {
        log(`[verify] failed ${step.name} (${elapsed(started)}): ${String(error)}`);

        return {
            code: 1,
            outcome: 'failed (did not start)',
            seconds: secondsSince(started).toFixed(1),
        };
    } finally {
        clearInterval(heartbeat);
    }
}

/** What each block that ran took and how it ended, for whoever opens the run and not its log. */
function writeSummary(rows, { summaryFile, log }) {
    if (summaryFile === undefined || rows.length === 0) {
        return;
    }

    const lines = [
        '### Gate timings',
        '',
        '| Step | Result | Seconds |',
        '| --- | --- | ---: |',
        ...rows.map(({ name, outcome, seconds }) => `| ${name} | ${outcome} | ${seconds} |`),
        '',
    ];

    try {
        appendFileSync(summaryFile, `${lines.join('\n')}\n`);
    } catch (error) {
        log(`[verify] could not write the summary to ${summaryFile}: ${String(error)}`);
    }
}

/** Every block runs, whatever the ones before it said: one run names everything there is to fix. */
async function runBlocks(steps, settings, rows) {
    const failed = [];

    for (const step of steps) {
        const { code, outcome, seconds } = await runBlock(step, settings);

        rows.push({ name: step.name, outcome, seconds });

        if (code !== 0) {
            failed.push({ name: step.name, code });
        }
    }

    if (failed.length > 0) {
        settings.log(`[verify] to fix: ${failed.map(({ name }) => name).join(', ')}`);
    }

    return failed[0]?.code ?? 0;
}

/**
 * Runs real Node children in order, keeping the active block visible until it exits. One that
 * fails does not stop the rest.
 * @param {readonly Step[]} steps
 * @param {Options} options
 * @returns {Promise<number>} the first failing exit code, or zero when every block passes
 */
export async function runVerification(steps, options = {}) {
    const settings = { log: console.log, heartbeatMs: 15_000, ...options };
    const rows = [];

    try {
        return await runBlocks(steps, settings, rows);
    } finally {
        writeSummary(rows, settings);
    }
}

/**
 * Selects complete ordered scopes; npm runs through Node so Windows needs no shell shim.
 * @param {string} scope
 * @param {string} npm the npm CLI provided by npm_execpath
 * @returns {Step[]}
 */
export function verificationSteps(scope, npm) {
    if (!Object.hasOwn(SCOPES, scope)) {
        throw new Error(`Unknown verify scope: ${scope}`);
    }

    return SCOPES[scope].map(([name, ...args]) => ({ name, args: [npm, 'run', name, ...args] }));
}

async function main() {
    const npm = process.env.npm_execpath;

    if (npm === undefined) {
        throw new Error(
            'Run verification with npm run verify, verify:checks or verify:tests-build.',
        );
    }

    process.exitCode = await runVerification(verificationSteps(process.argv[2] ?? 'all', npm), {
        summaryFile: process.env['GITHUB_STEP_SUMMARY'],
    });
}

// Node resolves module URLs through links, while argv keeps the entry path the caller used.
if (
    process.argv[1] !== undefined &&
    realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
    try {
        await main();
    } catch (error) {
        console.error(String(error));
        process.exitCode = 1;
    }
}
