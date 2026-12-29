import { readdirSync } from 'node:fs';

import { partNamed, partsOf, SECONDS } from './e2e-parts.mjs';

/**
 * Two budgets, and only one of them is an assertion. Each `expect` waits ten seconds, which is
 * what catches a control that never appears. The per-test budget covers a whole flow instead:
 * two Electron launches, a repository laid out on disk and the editor loaded, which already costs
 * nineteen seconds on a Windows runner. Thirty left nothing for a slower one.
 */
export const E2E_CONFIG = {
    expect: { timeout: 10_000 },
    fullyParallel: false,
    outputDir: 'test-results',
    // A hosted Windows runner now and then takes long to open an Electron window, in a different
    // test each run; the launch has its own budget and ends a window that misses it. One more try
    // on CI covers what is left, and the report names a test that needed it as flaky. A test that
    // needs two is broken, and a third run of it would only spend minutes hiding that.
    retries: process.env['CI'] === undefined ? 0 : 1,
    // An app that does not open fails every test the same way. Three are enough to say so; the
    // rest would wait out their budgets one by one on a runner billed by the minute.
    maxFailures: process.env['CI'] === undefined ? 0 : 3,
    reporter: 'line',
    // The run ends naming the slowest files, so where the minutes of a runner go is read from
    // the log of any run instead of guessed. The default only names a file past five minutes; ten
    // seconds is what `e2e-parts.mjs` keeps a table of, to deal the files out by what they cost.
    reportSlowTests: { max: 30, threshold: 10_000 },
    testDir: 'tests/e2e',
    timeout: 90_000,
    use: {
        screenshot: 'only-on-failure',
        trace: 'retain-on-failure',
    },
    workers: 1,
};

/**
 * The cases a run opens and how many windows at a time, by the name `MANDOR_E2E_CASES` gives. A
 * case tagged `@medida` reads memory or time, which another window beside it would change, so it
 * runs alone; the rest run three at a time, a file at a time each. `@sistema` is what a case that
 * leans on the operating system carries: the only ones Windows and macOS open in the merge queue.
 */
export const CASE_GROUPS = {
    todos: {},
    libre: { grepInvert: /@medida/u, workers: 3 },
    medida: { grep: /@medida/u },
    sistema: { grep: /@sistema/u },
};

/** What the group the environment names changes of the config; no name is every case. */
function groupOf(name = 'todos') {
    if (!Object.hasOwn(CASE_GROUPS, name)) {
        throw new RangeError(
            `not a group of cases (${Object.keys(CASE_GROUPS).join(', ')}): ${name}`,
        );
    }

    return CASE_GROUPS[name];
}

/**
 * The heaviest files of an app go to its first parts. Dealt the same way for both apps, one
 * machine would open the heaviest of each, so those of sync are handed out from the last part
 * back.
 */
const PART_ORDER = {
    async: (parts) => parts,
    sync: (parts) => parts.toReversed(),
};

/** The spec files `e2e-parts.mjs` deals to the part named, or all of them when none is. */
function partOf(app, part, testDir) {
    if (part === undefined) {
        return {};
    }

    const { current, total } = partNamed(part);
    const files = readdirSync(testDir).filter((name) => name.endsWith('.spec.ts'));

    return { testMatch: PART_ORDER[app](partsOf(files, SECONDS[app], total))[current - 1] };
}

/**
 * The run of one app: all of it, or what the environment names of it. `MANDOR_E2E_SHARD` (`1/2`,
 * the first of two machines) keeps a part of the spec files, dealt by `e2e-parts.mjs` and not by
 * Playwright's `--shard`, which cuts by number of tests: see there. `MANDOR_E2E_CASES` keeps a
 * group of the cases in them.
 *
 * @param {'async' | 'sync'} app
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string | URL} [testDir] where the spec files are read from: relative to where Playwright runs
 */
export function e2eConfigOf(app, env = process.env, testDir = E2E_CONFIG.testDir) {
    const chosen = {
        ...groupOf(env['MANDOR_E2E_CASES']),
        ...partOf(app, env['MANDOR_E2E_SHARD'], testDir),
    };

    return Object.keys(chosen).length === 0 ? E2E_CONFIG : { ...E2E_CONFIG, ...chosen };
}
