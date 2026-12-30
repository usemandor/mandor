import { readdirSync, readFileSync } from 'node:fs';

import { partNamed, partsOf, secondsOf } from './e2e-parts.mjs';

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
 * case tagged `@medida` reads memory or time, or needs the window to keep the focus: another window
 * beside it would change that, so it runs alone; the rest run three at a time, a file at a time
 * each. `@sistema` is what a case that leans on the operating system carries: the only ones Windows
 * and macOS open in the merge queue.
 */
export const CASE_GROUPS = {
    todos: {},
    libre: { grepInvert: /@medida/u, workers: 3 },
    medida: { grep: /@medida/u },
    sistema: { grep: /@sistema/u },
};

/** What the group the environment names changes of the config; no name is every case. */
function groupOf(name) {
    if (!Object.hasOwn(CASE_GROUPS, name)) {
        throw new RangeError(
            `not a group of cases (${Object.keys(CASE_GROUPS).join(', ')}): ${name}`,
        );
    }

    return CASE_GROUPS[name];
}

const APPS = ['async', 'sync'];

function specsOf(app) {
    return new URL(`../../apps/${app}/tests/e2e/`, import.meta.url);
}

/**
 * Which files a group has cases in. Only the measured cases are few enough to matter: dealt with
 * every other file, those without one would weigh in the deal and run nothing.
 */
const FILES_OF = {
    todos: () => true,
    libre: () => true,
    medida: (app, name) => readFileSync(new URL(name, specsOf(app)), 'utf8').includes('@medida'),
    sistema: () => true,
};

/** The spec files of both apps a group runs, each as `app/file`, and what the slow ones cost. */
function filesOfBoth(cases) {
    const seconds = {};
    const files = APPS.flatMap((app) => {
        for (const [name, measured] of Object.entries(secondsOf(app, cases))) {
            seconds[`${app}/${name}`] = measured;
        }

        return readdirSync(specsOf(app))
            .filter((name) => name.endsWith('.spec.ts') && FILES_OF[cases](app, name))
            .map((name) => `${app}/${name}`);
    });

    return { files, seconds };
}

/**
 * The spec files of an app in the part named, or all of them when none is. A machine opens both
 * apps, so the files of the two are dealt together: apart, one machine could get the heaviest of
 * each.
 */
function partOf(app, { part, cases }) {
    if (part === undefined) {
        return {};
    }

    const { current, total } = partNamed(part);
    const { files, seconds } = filesOfBoth(cases);
    const mine = partsOf(files, seconds, total)[current - 1].filter((file) =>
        file.startsWith(`${app}/`),
    );

    return { testMatch: mine.map((file) => file.slice(app.length + 1)) };
}

/**
 * The run of one app: all of it, or what the environment names of it. `MANDOR_E2E_SHARD` (`1/2`,
 * the first of two machines) keeps a part of the spec files, dealt by `e2e-parts.mjs` and not by
 * Playwright's `--shard`, which cuts by number of tests: see there. `MANDOR_E2E_CASES` keeps a
 * group of the cases in them.
 *
 * @param {'async' | 'sync'} app
 * @param {NodeJS.ProcessEnv} [env]
 */
export function e2eConfigOf(app, env = process.env) {
    const cases = env['MANDOR_E2E_CASES'] ?? 'todos';
    const chosen = {
        ...groupOf(cases),
        ...partOf(app, { part: env['MANDOR_E2E_SHARD'], cases }),
    };

    return Object.keys(chosen).length === 0 ? E2E_CONFIG : { ...E2E_CONFIG, ...chosen };
}
