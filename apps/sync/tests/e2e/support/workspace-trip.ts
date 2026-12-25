// A whole workspace going out and coming back in, read off the disk of the run.

import { expect, type Page } from '@playwright/test';
import { parse } from 'yaml';

import { diskTree, onDisk, workspaceNamed } from '../../../../../tools/workspace/disk-by-name.mjs';
import { snapshotOf, workspaceFiles } from '../../../../../tools/workspace/workspace-snapshot.mjs';
import { importWorkspace, openWorkspacesPanel } from './exchange-flow.js';

async function filesOf(repoRoot: string, name: string): Promise<Record<string, string>> {
    const tree = diskTree(repoRoot);
    const directory = onDisk(await workspaceNamed(tree, name), `the workspace ${name}`);

    return workspaceFiles(tree, directory);
}

/** A workspace of the disk of the run, every file of it written with the names it goes by. */
export async function snapshotOnDisk(
    repoRoot: string,
    name: string,
): Promise<Record<string, string>> {
    return snapshotOf(await filesOf(repoRoot, name));
}

const ENVIRONMENTS = 'environments/';

/**
 * The files of a workspace as they are written, each under the names it goes by. Environments go
 * apart: a folder of another tool can bring one name once per collection.
 */
export async function filesOnDisk(repoRoot: string, name: string): Promise<[string, string][]> {
    const all = Object.entries(await filesOf(repoRoot, name));
    const rest = all.filter(([path]) => !path.startsWith(ENVIRONMENTS));
    const labels = Object.keys(snapshotOf(Object.fromEntries(rest)));
    const environments = all.filter(([path]) => path.startsWith(ENVIRONMENTS));

    return [
        ...rest.map(([, text], at): [string, string] => [labels[at] ?? '', text]),
        ...environments.map(([, text]): [string, string] => [
            `${ENVIRONMENTS}${(parse(text) as { name: string }).name}.yaml`,
            text,
        ]),
    ];
}

/** The panel of the workspaces, with the file dropped in: the new workspace is the open one. */
export async function bringIn(page: Page, from: string, text: string, name: string): Promise<void> {
    await openWorkspacesPanel(page, from);
    await importWorkspace(page, text);
    await expect(page.getByRole('button', { exact: true, name })).toBeVisible();
}
