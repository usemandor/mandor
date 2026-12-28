import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { run } from '../../src/git/run.js';
import { readHistoryEntry } from '../../src/history/read-history-entry.js';
import type { ChangedFile } from '../../src/history/history-entry.js';
import { commitAll } from '../../src/repo/commit-all.js';

import { initializedRepos, type Repo } from './repo.js';

export const WS = 'workspaces/shop';
export const COL = `${WS}/collections/orders`;
export const CREATE = `${COL}/create.yaml`;
export const SHOW = `${COL}/show.yaml`;
export const QA = `${WS}/environments/qa.yaml`;
export const GUIDE = `${WS}/docs/guide.md`;
export const LIVE = `${WS}/connections/live.yaml`;

/** A small origin: one of each thing the history can name. */
export const LAYOUT: Record<string, string> = {
    'mandor.yaml': 'workspaces:\n  - shop\n',
    [`${WS}/workspace.yaml`]: 'name: Tienda\n',
    [`${WS}/collections/collections.yaml`]: 'order:\n  - orders\n',
    [`${COL}/collection.yaml`]: 'name: Pedidos\norder:\n  - create\n  - show\n',
    [CREATE]: 'name: Crear pedido\nurl: https://api.test/orders\nmethod: POST\n',
    [SHOW]: 'name: Ver pedido\nurl: https://api.test/orders/1\n',
    [QA]: 'id: qa\nname: QA\nvariables:\n  - name: token\n    enabled: true\n    secret: true\n    value: ""\n',
    [`${WS}/docs/docs.yaml`]: 'order:\n  - guide.md\n',
    [GUIDE]: '---\ntitle: Guía de inicio\n---\n\nHola\n',
    [LIVE]: 'name: En vivo\nurl: wss://api.test\n',
};

/** Writes each file, or removes it for a null; a path ending in `/` removes the folder. */
async function put(root: string, files: Record<string, string | null>): Promise<void> {
    for (const [path, text] of Object.entries(files)) {
        if (text === null) {
            await rm(join(root, path), { recursive: true, maxRetries: 10, force: true });
            continue;
        }

        await mkdir(dirname(join(root, path)), { recursive: true });
        await writeFile(join(root, path), text, 'utf8');
    }
}

/** Writes the files and saves them as one change; answers its id. */
export async function saved(
    root: string,
    files: Record<string, string | null>,
    message = 'update files',
): Promise<string> {
    await put(root, files);
    await commitAll(root, message);

    return run(['rev-parse', 'HEAD'], root);
}

/**
 * Saves as someone outside the app would, with nothing held back: the way a value marked secret
 * gets into a history.
 */
export async function committed(
    root: string,
    files: Record<string, string | null>,
): Promise<string> {
    await put(root, files);
    await run(['add', '-A'], root);
    await run(['commit', '-q', '-m', 'outside'], root);

    return run(['rev-parse', 'HEAD'], root);
}

/** The text of a file of the repo, or null when it is not there. */
export async function read(root: string, path: string): Promise<string | null> {
    return access(join(root, path)).then(
        () => readFile(join(root, path), 'utf8'),
        () => null,
    );
}

/** The id git gives the whole tree as it is committed. */
export function tree(root: string): Promise<string> {
    return run(['rev-parse', 'HEAD^{tree}'], root);
}

/** The id git gives the text a file had in one change. */
export function blobOf(root: string, path: string, rev = 'HEAD'): Promise<string> {
    return run(['rev-parse', `${rev}:${path}`], root);
}

/** What one change did to `path`, as the history reads it. */
export async function changedFile(root: string, id: string, path: string): Promise<ChangedFile> {
    const entry = await readHistoryEntry(root, id);
    const file = entry?.files.find((each) => each.path === path);

    if (file === undefined) {
        throw new Error(`the change holds nothing at ${path}`);
    }

    return file;
}

/** An environment with one variable, `token`, as the app writes it. */
export function environment(value: string, secret: boolean): string {
    return `id: qa\nname: QA\nvariables:\n  - name: token\n    enabled: true\n    secret: ${String(secret)}\n    value: ${value}\n`;
}

/** Repos that already hold `LAYOUT`, one copy for each test of a file. */
export function origins(): () => Promise<Repo> {
    const copies = initializedRepos();

    return async () => {
        const repo = await copies();

        await saved(repo.root, LAYOUT, 'create workspace Tienda');

        return repo;
    };
}
