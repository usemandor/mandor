import { simpleGit } from 'simple-git';

import { answerAtEnd } from './answer-at-end.js';
import { gitErrorCodeOf } from './git-error-code.js';
import { isForcingPush } from './forcing-push.js';
import { GitError } from './git-error.js';
import { networkEnv, type NetworkAccess } from './network-access.js';
import { httpStall, isSshUrl, sshStallCommand } from './stall.js';
import { removeStaleLocks } from './stale-locks.js';
import { whileLocked } from './while-locked.js';

// A call to a host ends in a failure instead of hanging: nobody is at the other side to wait.
const NETWORK_TIMEOUT_MS = 60_000;

/**
 * simple-git 4 strips every git-named variable from the ambient environment before spawning
 * git. These six are the ones meant to travel: the suite pins identity and config isolation
 * with them, and in production they are there only when the user's own session sets them.
 */
const AMBIENT = [
    'GIT_AUTHOR_NAME',
    'GIT_AUTHOR_EMAIL',
    'GIT_COMMITTER_NAME',
    'GIT_COMMITTER_EMAIL',
    'GIT_CONFIG_GLOBAL',
    'GIT_CONFIG_SYSTEM',
] as const;

/**
 * A link that comes down from an origin is written as a plain file holding where it pointed.
 * Checked out as a link, a repo from elsewhere could point a doc or an environment at any file
 * of this machine: the window would show it, a request could send it, and saving would write
 * through it. Every call carries it, so no checkout, merge or restore can make a link.
 *
 * Long paths are on for the same reason: a collection nests ids, and on Windows a checkout of
 * a deep one fails when the setting is off.
 *
 * Mandor commits by itself, at every pause of the work, and nobody is there to approve a
 * signature or to read a hook: a signature the person set up for their own commits would ask at
 * every save, and a signer or a hook that fails would keep every commit out for good. Its
 * commits are never signed and run no hook; the person's own commits keep their settings.
 *
 * The same goes for what the person ignores or checks in their own repos. With no file of
 * excludes, neither theirs nor the default one in their config folder, a doc or a `.bak` they
 * ignore elsewhere still travels. With no check of line endings, a file written with CRLF does
 * not make the commit fail.
 */
const CONFIG = [
    'core.symlinks=false',
    'core.longpaths=true',
    'core.hooksPath=/dev/null',
    'commit.gpgSign=false',
    'push.gpgSign=false',
    'core.excludesFile=',
    'core.safecrlf=false',
];

/** The key of a setting: simple-git lets through only the ones it is told about. */
function keyOf(setting: string): string {
    return setting.slice(0, setting.indexOf('='));
}

const ALLOWED_CONFIG = CONFIG.map(keyOf);

/** No path of the app rewrites what an origin holds: the call is refused before git is asked. */
function refuseForcing(args: string[]): void {
    if (isForcingPush(args)) {
        throw new GitError('git-failed', 'refused a push that would rewrite the origin');
    }
}

/**
 * The only place in the repository that spawns git. A second one would be a path without
 * these guarantees: every failure mapped to a code, and the output of git kept in the log.
 */
export async function run(args: string[], root: string): Promise<string> {
    // Only the trailing newline goes: a leading space is data in the porcelain format.
    return (await runText(args, root)).trimEnd();
}

/**
 * What git printed, byte for byte. The text of a file is the one thing whose last newline is
 * data, and a merge of two texts reads it: trimming it would hand the merge a file that never
 * existed.
 */
export async function runText(args: string[], root: string): Promise<string> {
    refuseForcing(args);

    const git = simpleGit({
        allowConfig: ALLOWED_CONFIG,
        allowEnvironment: [...AMBIENT],
        baseDir: root,
        config: CONFIG,
    }).outputHandler(answerAtEnd);

    try {
        return await whileLocked(
            () => Promise.resolve(git.raw(args)),
            async () =>
                removeStaleLocks((await git.raw(['rev-parse', '--absolute-git-dir'])).trim()),
        );
    } catch (error) {
        throw new GitError(gitErrorCodeOf(error), String(error));
    }
}

/**
 * The variables Mandor itself puts in the environment of a call that crosses the network: the
 * guarantee that git never prompts, by the terminal or by an asker, which it only ever empties,
 * and the header that carries a token.
 */
const NETWORK_KEYS = [
    'GIT_TERMINAL_PROMPT',
    'GIT_ASKPASS',
    'GIT_CONFIG_COUNT',
    'GIT_CONFIG_KEY_0',
    'GIT_CONFIG_VALUE_0',
    'GIT_SSH_COMMAND',
] as const;

/** The plain names simple-git guards besides the ones that start with `GIT_`. */
const GUARDED_PLAIN = ['editor', 'pager', 'prefix', 'ssh_askpass', 'visual'];

/**
 * Everything the session has, minus what simple-git guards: the child must still find its PATH,
 * and a guarded name handed over through `.env()` is a refusal where an inherited one is only
 * dropped. What Mandor needs of the `GIT_` names is in `AMBIENT`.
 */
function sessionEnv(): Record<string, string> {
    const kept = Object.entries(process.env).filter(([key]) => {
        const name = key.toLowerCase();

        if (GUARDED_PLAIN.includes(name)) {
            return false;
        }

        return !name.startsWith('git_') || AMBIENT.some((own) => own === key);
    });

    return Object.fromEntries(kept) as Record<string, string>;
}

/**
 * What makes ssh give up a host that went silent. It takes the place of the ssh of git alone:
 * whoever set a command of their own for it keeps it as it is.
 */
async function stallingSsh(url: string, root: string | null): Promise<Record<string, string>> {
    if (!isSshUrl(url)) {
        return {};
    }

    // A setting nobody made comes back empty: git exits 1 with nothing to say, and no error.
    const theirs = await run(['config', '--get', 'core.sshCommand'], root ?? process.cwd());

    return theirs === '' ? { GIT_SSH_COMMAND: sshStallCommand() } : {};
}

/**
 * Runs git against a host. `root` is the working copy, or null for a question that needs none
 * (`ls-remote`, the first `clone`). The access is what the call may present and nothing else
 * crosses: see `networkEnv`.
 */
export async function runNetwork(
    args: string[],
    root: string | null,
    access: NetworkAccess,
): Promise<string> {
    refuseForcing(args);

    const ssh = await stallingSsh(access.url, root);
    const stall = httpStall();

    access.signal?.throwIfAborted();

    const git = simpleGit({
        ...(access.signal === undefined ? {} : { abort: access.signal }),
        allowConfig: [...ALLOWED_CONFIG, ...stall.map(keyOf)],
        allowEnvironment: [...AMBIENT, ...NETWORK_KEYS],
        ...(root === null ? {} : { baseDir: root }),
        config: [...CONFIG, ...stall],
        timeout: { block: NETWORK_TIMEOUT_MS },
        // The header is built here from the access, and the config paths are the session's own:
        // neither is input from outside, which is what these two guards exist to stop.
        unsafe: { allowUnsafeConfigEnvCount: true, allowUnsafeConfigPaths: true },
    })
        .env({ ...sessionEnv(), ...networkEnv(access), ...ssh })
        .outputHandler(answerAtEnd);

    try {
        return (await git.raw(args)).trimEnd();
    } catch (error) {
        throw new GitError(gitErrorCodeOf(error), String(error));
    }
}
