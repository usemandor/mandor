import { access } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { listOrigins, repoFile, type StoredOrigin } from '@mandor/store-fs';

import { UsageError } from '../cli/usage-error.js';
import type { AppName } from './app-names.js';
import { NoOriginError } from './no-origin-error.js';
import type { WriteBatch } from './write-batch.js';

/**
 * The folder each app keeps its data in, inside the one of the system: Electron names it after
 * the manifest of the app, and the build does not rename it.
 */
const APP_FOLDERS: Record<AppName, string> = { request: '@mandor/sync', realtime: '@mandor/async' };

/** The folder an app keeps its data in, where its list of origins is. */
export function userDataOf(appData: string, app: AppName): string {
    return join(appData, APP_FOLDERS[app]);
}

/** A repo the CLI reads: the name the person knows it by, its id and its folder. */
export type KnownRepo = {
    origin: string;
    id: string;
    root: string;
    /**
     * Whether what the CLI writes there is committed. An origin of the app is: its history is the
     * app's, and a change left pending would hold its sync back. A folder handed with `--repo`
     * is not: git there belongs to whoever runs the CLI, as the job of a CI.
     */
    commits: boolean;
    /** The batch whose end saves what is written here; with none, each write saves itself. */
    batch?: WriteBatch | undefined;
};

export type RepoAsk = {
    appData: string;
    apps: readonly AppName[];
    /** The folders written with `--repo`; with any, the origins of the machine are not read. */
    repos: readonly string[];
    /** The name written with `--origin`; null reads every origin. */
    origin: string | null;
};

/** A folder with no `mandor.yaml` is a mistake of the command: it would read as empty. */
async function handedRepo(dir: string): Promise<KnownRepo> {
    const root = resolve(dir);

    await access(repoFile(root)).catch(() => {
        throw new UsageError(`No repo in "${dir}": --repo takes a folder with a mandor.yaml.`);
    });

    return { origin: dir, id: root, root, commits: false };
}

/**
 * A folder handed on the command line stands for itself: it is its own name and its own id.
 * Written twice, it is read once, under the first way it was written.
 */
function handed(repos: readonly string[]): Promise<KnownRepo[]> {
    const folders = new Map<string, string>();

    for (const dir of repos) {
        folders.set(resolve(dir), folders.get(resolve(dir)) ?? dir);
    }

    return Promise.all([...folders.values()].map(handedRepo));
}

async function stored(appData: string, apps: readonly AppName[]): Promise<StoredOrigin[]> {
    const lists = await Promise.all(apps.map((app) => listOrigins(userDataOf(appData, app))));

    return lists.flat();
}

function named(origins: readonly StoredOrigin[], name: string | null): StoredOrigin[] {
    const kept = origins.filter((origin) => name === null || origin.name === name);
    const names = [...new Set(origins.map((origin) => origin.name))].join(', ');

    if (kept.length === 0) {
        throw new UsageError(`No origin is named "${String(name)}". The origins here: ${names}.`);
    }

    return kept;
}

/**
 * Checks what a server of tools was started with before it serves, so a name written wrong says
 * why at once. A machine with no origin yet is no mistake, and is answered `false`: each tool
 * says so when it is called.
 */
export async function hasOrigin(ask: RepoAsk): Promise<boolean> {
    try {
        await knownRepos(ask);

        return true;
    } catch (error) {
        if (!(error instanceof NoOriginError)) {
            throw error;
        }

        return false;
    }
}

/**
 * The repos a command reads: the folders it was handed, or the origins each app of this machine
 * remembers, the same list its window shows.
 */
export async function knownRepos(ask: RepoAsk): Promise<KnownRepo[]> {
    if (ask.repos.length > 0 && ask.origin !== null) {
        throw new UsageError('Pass --repo or --origin, not both.');
    }

    if (ask.repos.length > 0) {
        return handed(ask.repos);
    }

    const origins = await stored(ask.appData, ask.apps);

    if (origins.length === 0) {
        throw new NoOriginError();
    }

    return named(origins, ask.origin).map(({ name, id, root }) => ({
        origin: name,
        id,
        root,
        commits: true,
    }));
}
