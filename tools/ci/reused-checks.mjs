/**
 * The checks a fix of a pull request does not have to repeat.
 *
 * Fixing a failed check takes a commit, and a commit starts the whole workflow. A minute of Windows
 * is billed as two and one of macOS as ten, and an e2e test changes nothing those jobs answer about
 * the code: a check of theirs that was green stays proven while only e2e tests change after it.
 * Linux always runs, so those tests still run once, and lint reads them. Code that changed since
 * the proof, or a proof that cannot be compared with the commit, repeats the check.
 *
 * A merge queue entry reuses nothing: the queue tests the tree the base and the entries ahead of it
 * make, and no earlier run saw that tree.
 */

import { execFileSync } from 'node:child_process';

/** The node tests of Windows run in two parts, one job each, and the check is proven by both. */
export const WINDOWS_VERIFY = ['verify 1/2 (windows-latest)', 'verify 2/2 (windows-latest)'];

/** The one job Windows and macOS each open their windows in: the cases that lean on the system. */
export const SYSTEM_E2E = {
    windows: 'e2e system (windows-latest)',
    macos: 'e2e system (macos-latest)',
};

/**
 * The checks billed at a multiple, by the name each one is reused under, and the jobs of a run
 * that prove it. A check of several jobs is proven by all of them, green in the same run: the half
 * that passed says nothing of the one that did not.
 */
const COSTLY_CHECKS = {
    'verify (windows-latest)': WINDOWS_VERIFY,
    ...Object.fromEntries(Object.values(SYSTEM_E2E).map((job) => [job, [job]])),
};

const E2E_TESTS = /^apps\/[^/]+\/tests\/e2e\//u;

/** How many earlier runs of the pull request are read: a long chain of fixes runs everything. */
const RUNS_READ = 10;

/**
 * @param {readonly { sha: string; green: readonly string[] }[]} runs the earlier runs, newest first
 * @param {(sha: string) => readonly string[] | null} filesSince what changed since that commit, or
 * null when it cannot be told
 * @returns {Set<string>}
 */
export function reusedChecks(runs, filesSince) {
    const reused = Object.entries(COSTLY_CHECKS).filter(([, proofs]) => {
        const proof = runs.find(({ green }) => proofs.every((job) => green.includes(job)));

        return (
            proof !== undefined &&
            filesSince(proof.sha)?.every((file) => E2E_TESTS.test(file)) === true
        );
    });

    return new Set(reused.map(([check]) => check));
}

function gh(args) {
    return JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }));
}

/** What each earlier run of the branch left green, read in the attempt that counts. */
function earlierRuns(branch, runId) {
    const runs = gh([
        'run',
        'list',
        '--workflow=ci.yml',
        `--branch=${branch}`,
        `--limit=${String(RUNS_READ)}`,
        '--json=databaseId,headSha',
    ]);

    return runs
        .filter(({ databaseId }) => String(databaseId) !== runId)
        .map(({ databaseId, headSha }) => {
            const { jobs } = gh(['run', 'view', String(databaseId), '--json=jobs']);
            const green = jobs.filter((job) => job.conclusion === 'success');

            return { sha: headSha, green: green.map((job) => job.name) };
        });
}

function filesBetween(sha, head) {
    try {
        return execFileSync('git', ['diff', '--name-only', sha, head], { encoding: 'utf8' })
            .split('\n')
            .filter((line) => line.length > 0);
    } catch {
        return null;
    }
}

/**
 * The checks this run leaves out. Reading the earlier runs is an optimisation of the bill: when it
 * fails, for a token that cannot read them or a service that is down, everything runs.
 *
 * @param {{ branch: string; head: string; runId: string; event: string }} commit
 * @param {(branch: string, runId: string) => ReturnType<typeof earlierRuns>} [read] the earlier
 * runs of the branch
 * @returns {Set<string>}
 */
export function readReusedChecks({ branch, head, runId, event }, read = earlierRuns) {
    if (event === 'merge_group') {
        return new Set();
    }

    try {
        return reusedChecks(read(branch, runId), (sha) => filesBetween(sha, head));
    } catch (error) {
        console.log(`Earlier runs could not be read, so everything runs: ${String(error)}`);

        return new Set();
    }
}
