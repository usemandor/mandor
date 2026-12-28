import type { CliIo } from '../cli/cli-io.js';
import type { AppName } from '../repos/app-names.js';
import { knownRepos, type KnownRepo } from '../repos/known-repos.js';
import { NoOriginError } from '../repos/no-origin-error.js';
import { type FoundWorkspace, repoWorkspaces } from '../repos/repo-workspaces.js';
import type { WriteBatch } from '../repos/write-batch.js';
import type { McpAllow } from './mcp-options.js';

/** What the server was started with: where it reads, what it serves and what it may do. */
export type McpContext = {
    io: CliIo;
    /** The folders written with `--repo`; with none, the origins of the machine. */
    repos: readonly string[];
    /** The origin written with `--origin`; null serves every one. */
    origin: string | null;
    /** The only app whose own tools are offered (`--app`); null offers those of both. */
    app: AppName | null;
    allow: McpAllow;
    /**
     * Aborted once the server stops serving, when the agent closes its end or at the first
     * Ctrl+C: a write that has not taken its turn by then never starts.
     */
    ended: AbortSignal;
    /** Set for a `--batch`: its writes are saved together when it ends. */
    batch?: WriteBatch | undefined;
};

/** What an agent is told while the machine has no origin: only the person can open the app. */
export const NO_ORIGIN_YET =
    'Mandor has no origin on this machine yet: ask the person to open Mandor once, then call again.';

/** The repos served now, of the apps asked for. */
export async function servedRepos(
    context: McpContext,
    apps: readonly AppName[] = ['request', 'realtime'],
): Promise<KnownRepo[]> {
    try {
        const repos = await knownRepos({
            appData: context.io.appData,
            apps,
            repos: context.repos,
            origin: context.origin,
        });

        return repos.map((repo) => ({ ...repo, batch: context.batch }));
    } catch (error) {
        if (error instanceof NoOriginError) {
            throw new Error(NO_ORIGIN_YET, { cause: error });
        }

        throw error;
    }
}

/**
 * The workspaces of every repo the server serves, read again on each call: an origin the app
 * adds while the server runs is there for the next call, and so is whatever the app wrote. What a
 * repo could not read goes to the log of the server, never to the agent's channel.
 */
export async function servedWorkspaces(context: McpContext): Promise<FoundWorkspace[]> {
    return repoWorkspaces(await servedRepos(context), context.io.err);
}
