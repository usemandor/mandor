import { spawn } from 'node:child_process';
import { appendFileSync, realpathSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

/**
 * The blocks of the gate in stages, and each stage in lanes: the lanes of a stage run beside each
 * other, the blocks of a lane one after another. The lint takes longer than the short checks put
 * together, so it has a lane of its own and they cost the run nothing. The types come after: they
 * hold a compiler per core, and beside the lint the two would outgrow the memory. The tests and
 * the build take every core, so they are a lane alone: beside something else, a test that reads
 * time would read the other's.
 */
const CHECKS = [
    [['lint']],
    [
        ['format:check'],
        ['tokens', '--', '--check'],
        ['icons', '--', '--check'],
        ['i18n', '--', '--check'],
        ['design'],
        ['guards'],
        ['plans'],
        ['depcruise'],
        ['unused'],
        ['duplicates'],
    ],
];
const TYPES = [[['typecheck']]];
const TESTS = [[['test:unit'], ['test:coverage']]];
const BUILD = [[['build']]];
const SCOPES = {
    all: [CHECKS, TYPES, TESTS, BUILD],
    checks: [CHECKS, TYPES],
    tests: [TESTS],
    build: [BUILD],
    'tests-build': [TESTS, BUILD],
};

/** @typedef {{ name: string; args: string[] }} Step */
/** @typedef {Step[][]} Stage lanes of blocks */
/**
 * `summaryFile` is where the table of the blocks goes when the run keeps one: the summary of the
 * step in GitHub Actions. Only `main` reads it from the environment, so a test of this module
 * never writes into the summary of the run that is running it. `write` receives what a block said
 * when it ran beside another and so could not say it as it went.
 * @typedef {{ cwd?: string; log?: (line: string) => unknown; write?: (said: string) => unknown; heartbeatMs?: number; summaryFile?: string }} Options
 */

function secondsSince(started) {
    return (performance.now() - started) / 1_000;
}

function elapsed(started) {
    return `${secondsSince(started).toFixed(1)}s`;
}

/** Runs one child. A block that is `held` keeps its output until it ends, then gives it whole. */
function childExit(args, { cwd, write, held }) {
    return new Promise((resolveExit, reject) => {
        const child = spawn(process.execPath, args, { cwd, stdio: held ? 'pipe' : 'inherit' });
        const said = [];

        child.stdout?.on('data', (chunk) => said.push(chunk));
        child.stderr?.on('data', (chunk) => said.push(chunk));
        child.once('error', reject);
        child.once('close', (code) => {
            if (said.length > 0) {
                write(Buffer.concat(said).toString('utf8'));
            }

            resolveExit(code ?? 1);
        });
    });
}

async function runBlock(step, settings) {
    const { log, heartbeatMs } = settings;
    const started = performance.now();

    log(`[verify] start ${step.name}`);

    const heartbeat = setInterval(() => {
        log(`[verify] running ${step.name} (${elapsed(started)})`);
    }, heartbeatMs);

    try {
        const code = await childExit(step.args, settings);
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

async function runLane(lane, settings) {
    const rows = [];

    for (const step of lane) {
        rows.push({ name: step.name, ...(await runBlock(step, settings)) });
    }

    return rows;
}

/** Every block runs, whatever the others said: one run names everything there is to fix. */
async function runStages(stages, settings, rows) {
    for (const lanes of stages) {
        const held = lanes.length > 1;
        const done = await Promise.all(lanes.map((lane) => runLane(lane, { ...settings, held })));

        rows.push(...done.flat());
    }

    const failed = rows.filter(({ code }) => code !== 0);

    if (failed.length > 0) {
        settings.log(`[verify] to fix: ${failed.map(({ name }) => name).join(', ')}`);
    }

    return failed[0]?.code ?? 0;
}

/**
 * Runs real Node children, stage after stage, keeping each active block visible until it exits.
 * One that fails does not stop the rest.
 * @param {readonly Stage[]} stages
 * @param {Options} options
 * @returns {Promise<number>} the first failing exit code in the order of the stages, or zero
 */
export async function runVerification(stages, options = {}) {
    const settings = {
        log: console.log,
        write: (said) => process.stdout.write(said),
        heartbeatMs: 15_000,
        ...options,
    };
    const rows = [];

    try {
        return await runStages(stages, settings, rows);
    } finally {
        writeSummary(rows, settings);
    }
}

/**
 * Selects complete scopes; npm runs through Node so Windows needs no shell shim.
 * @param {string} scope
 * @param {string} npm the npm CLI provided by npm_execpath
 * @returns {Stage[]}
 */
export function verificationStages(scope, npm) {
    if (!Object.hasOwn(SCOPES, scope)) {
        throw new Error(`Unknown verify scope: ${scope}`);
    }

    const stepOf = ([name, ...args]) => ({ name, args: [npm, 'run', name, ...args] });

    return SCOPES[scope].map((lanes) => lanes.map((lane) => lane.map(stepOf)));
}

async function main() {
    const npm = process.env.npm_execpath;

    if (npm === undefined) {
        throw new Error(
            'Run verification with npm run verify, verify:checks or verify:tests-build.',
        );
    }

    process.exitCode = await runVerification(verificationStages(process.argv[2] ?? 'all', npm), {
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
