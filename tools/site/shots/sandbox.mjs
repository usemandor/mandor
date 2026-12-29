import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** The folder of an app inside the origins, as each app names its own. */
const REPO_FOLDERS = { async: 'realtime', sync: 'request' };

/** A second workspace, so a repo has one of its app before a workspace file comes in. */
const OTHER_WORKSPACE = 'Billing';

/** The command line that ships with the apps, built by `npm run build`. */
const CLI = resolve('apps', 'cli', 'dist', 'mandor.mjs');

const DATA = join(import.meta.dirname, 'data');

function mandor(...args) {
    return run(process.execPath, [CLI, ...args]);
}

/** The workspace of the data file goes first in the list: it is the one the app opens. */
async function openFirst(repoRoot, name) {
    const folders = await readdir(join(repoRoot, 'workspaces'));
    const names = await Promise.all(
        folders.map((folder) =>
            readFile(join(repoRoot, 'workspaces', folder, 'workspace.yaml'), 'utf8'),
        ),
    );
    const id = folders[names.findIndex((text) => text.includes(`name: ${name}`))];
    const file = join(repoRoot, 'mandor.yaml');
    const text = await readFile(file, 'utf8');
    const others = folders.filter((folder) => folder !== id);
    const list = [id, ...others].map((folder) => `  - ${folder}\n`).join('');

    await writeFile(file, text.replace(/workspaces:\n(?: {2}- .*\n)+/u, `workspaces:\n${list}`));
}

/**
 * An origin of one app with the workspace of a data file, in a folder of its own: the app that
 * opens over it never reads nor writes the work of whoever uses the machine.
 */
export async function makeSandbox({ app, data, workspace }) {
    const root = await mkdtemp(join(tmpdir(), 'mandor-shots-'));
    const originsRoot = join(root, 'origins');
    const repoRoot = join(originsRoot, REPO_FOLDERS[app], 'local');
    const made = { app: REPO_FOLDERS[app], name: OTHER_WORKSPACE, origin: repoRoot };

    await mandor('init', repoRoot, '--app', REPO_FOLDERS[app], '--name', 'Local');
    await mandor('tool', 'create_workspace', JSON.stringify(made), '--repo', repoRoot);
    await mandor('import', join(DATA, data), '--new-workspace', '--repo', repoRoot);
    await openFirst(repoRoot, workspace);

    return {
        originsRoot,
        repoRoot,
        root,
        userDataDir: join(root, 'user-data'),
        remove: () => rm(root, { force: true, maxRetries: 10, recursive: true, retryDelay: 200 }),
    };
}
