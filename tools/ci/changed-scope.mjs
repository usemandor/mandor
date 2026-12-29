#!/usr/bin/env node
/**
 * Which windows a pull request has to open, read off the files it changes.
 *
 * The end-to-end runs open the packaged app on three systems, and the minutes of two of them are
 * billed at a multiple: Windows at two, macOS at ten. A change of prose opens none. A change of
 * code opens Linux and Windows. macOS opens only where the app meets the system, or when the pull
 * request carries the label `e2e:macos`. A job that does not run reports as skipped, and a skipped
 * job passes the gate. On top of that, a fix leaves out what an earlier run already proved
 * (`reused-checks.mjs`). Apart from the windows, the command line runs on the oldest node it
 * accepts when the change reaches what it ships.
 *
 * Whether Windows and macOS start at all is the workflow's decision, not this script's: the merge
 * queue starts them, and a pull request only when it carries the label `ci:full`. This script says
 * only whether the label is there (`full`).
 *
 * Linux opens every case; Windows and macOS only the ones tagged `@sistema`, which are those that
 * lean on the system (`e2e-full.yml` opens all of them on all three, weekly and before a release).
 *
 * Usage, in a workflow: `node tools/ci/changed-scope.mjs` with `QA_BASE` (the base to diff
 * against), `QA_LABELS` (the labels of the pull request, as JSON), `HEAD_REF`, `HEAD_SHA`,
 * `RUN_ID` and `CI_EVENT` (the name of the event) in the environment. It writes one `name=value`
 * per check to `GITHUB_OUTPUT`: `true` or `false`.
 *
 * A merge queue entry (`CI_EVENT=merge_group`) has no pull request: `QA_BASE` and `HEAD_SHA` are the
 * base and the head the queue built, labels count for nothing, and no earlier run is read, because
 * the queue tests a tree no earlier run saw.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { appPaths } from '../publish/app-paths.mjs';
import { readReusedChecks, SYSTEM_E2E } from './reused-checks.mjs';

const LABEL = 'e2e:macos';

/** What a pull request asks with to run the other systems as the merge queue will. */
const FULL_LABEL = 'ci:full';

/** Text for readers, which no window draws. */
const PROSE = [/^docs\//u, /^skills\//u, /\.md$/u];

/** The public site and what builds and publishes it, which no window of the apps draws either. */
const SITE = [
    /^site\//u,
    /^tools\/site\//u,
    /^tools\/tests\/site\//u,
    /^\.github\/workflows\/pages\.yml$/u,
];

/** The command line, which runs in a terminal: no window of the apps draws it either. */
const CLI = [/^apps\/cli\//u, /^tools\/cli\//u];

/**
 * What runs the command line on its oldest node besides what it ships: its smoke, the notices its
 * build writes into the package, the install, the job that runs it and the setup its tests load
 * there.
 */
const CLI_GATE = [
    /^tools\/cli\//u,
    /^tools\/notices\//u,
    /^package-lock\.json$/u,
    /^\.github\/workflows\/ci\.yml$/u,
    /^vitest\.config\.ts$/u,
    /^tools\/vitest\//u,
];

/** Where the app meets the system it runs on: what can work on Linux and break on a Mac. */
const SYSTEM = [
    /^apps\/[^/]+\/src\/(?:main|preload)\//u,
    /^packages\/host\//u,
    /^packages\/shell\/src\/components\/title-bar\//u,
    /^apps\/[^/]+\/(?:electron-builder\.yml|electron\.vite\.config\.ts|package\.json|playwright\.config\.ts)$/u,
    /^apps\/[^/]+\/resources\//u,
    /^apps\/[^/]+\/tests\/e2e\//u,
    /^package-lock\.json$/u,
    /^\.github\/(?:workflows|actions)\//u,
];

/**
 * @param {readonly string[]} files the paths the pull request changes, with `/`
 * @param {readonly string[]} labels the labels the pull request carries
 * @returns {{ e2e: boolean; macos: boolean }}
 */
export function scopeOf(files, labels) {
    if (files.length === 0 || labels.includes(LABEL)) {
        return { e2e: true, macos: true };
    }

    const drawn = files.filter((file) => ![...SITE, ...CLI].some((apart) => apart.test(file)));

    return {
        e2e: drawn.some((file) => !PROSE.some((prose) => prose.test(file))),
        macos: drawn.some((file) => SYSTEM.some((system) => system.test(file))),
    };
}

/**
 * What this run starts: the scope of the change, less what an earlier run proved. A label is a
 * request to run, and an earlier run does not answer it. `full` is the one label that starts
 * nothing here: it tells the workflow the pull request wants the other systems.
 *
 * Linux repeats whatever the scope reaches: a failure costs the least there, and nothing proved on
 * another system stands for it. Windows and macOS leave out their windows once proven.
 *
 * @param {{ e2e: boolean; macos: boolean }} scope
 * @param {ReadonlySet<string>} reused the names of the checks an earlier run proved
 * @param {readonly string[]} labels
 * @returns {Record<string, boolean>}
 */
export function checksToRun(scope, reused, labels) {
    const asked = labels.includes(LABEL);

    return {
        full: labels.includes(FULL_LABEL),
        e2e: scope.e2e,
        'verify-windows': !reused.has('verify (windows-latest)'),
        'e2e-windows': scope.e2e && !reused.has(SYSTEM_E2E.windows),
        'e2e-macos': scope.macos && (asked || !reused.has(SYSTEM_E2E.macos)),
    };
}

/**
 * What a run writes for the jobs that wait on it: one `name=value` line per check, `true` or
 * `false`.
 *
 * @param {Readonly<Record<string, unknown>>} checks
 * @returns {string}
 */
export function outputLines(checks) {
    return Object.entries(checks)
        .map(([name, value]) => `${name}=${JSON.stringify(value)}\n`)
        .join('');
}

/**
 * Whether the change reaches the command line. It bundles every package it reaches, so a commit
 * to one of them changes the program as much as a commit to its own folder.
 *
 * @param {readonly string[]} files the paths the pull request changes, with `/`
 * @param {readonly string[]} paths the folders whose commits change what the CLI ships (`appPaths`)
 * @returns {boolean}
 */
export function cliScope(files, paths) {
    if (files.length === 0) {
        return true;
    }

    return files.some(
        (file) =>
            CLI_GATE.some((gate) => gate.test(file)) ||
            paths.some((path) => file.startsWith(`${path}/`)),
    );
}

/**
 * The range a run reads and the labels it counts. A pull request is read as checked out, against
 * its base branch; a queue entry, between the base and the head the queue built.
 *
 * @param {Readonly<Record<string, string | undefined>>} env
 * @returns {{ base: string; head: string; labels: string[] }}
 */
export function runRange(env) {
    if (env['CI_EVENT'] !== 'merge_group') {
        return {
            base: env['QA_BASE'] ?? 'origin/main',
            head: 'HEAD',
            labels: JSON.parse(env['QA_LABELS'] ?? '[]'),
        };
    }

    const { QA_BASE: base, HEAD_SHA: head } = env;

    if (base === undefined || head === undefined) {
        throw new Error(
            'A merge queue entry needs QA_BASE and HEAD_SHA: the range the queue built.',
        );
    }

    return { base, head, labels: [] };
}

function changedFiles(base, head) {
    return execFileSync('git', ['diff', '--name-only', `${base}...${head}`], {
        encoding: 'utf8',
    })
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    const { base, head, labels } = runRange(process.env);
    const files = changedFiles(base, head);
    const checks = {
        ...checksToRun(
            scopeOf(files, labels),
            readReusedChecks({
                branch: process.env['HEAD_REF'] ?? '',
                head: process.env['HEAD_SHA'] ?? 'HEAD',
                runId: process.env['RUN_ID'] ?? '',
                event: process.env['CI_EVENT'] ?? '',
            }),
            labels,
        ),
        cli: cliScope(files, appPaths(join(import.meta.dirname, '..', '..'), 'cli')),
    };
    const lines = outputLines(checks);

    console.log(lines.trim());

    if (process.env['GITHUB_OUTPUT'] !== undefined) {
        appendFileSync(process.env['GITHUB_OUTPUT'], lines);
    }
}
