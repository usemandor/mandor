import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Who writes from elsewhere: a name of the pictures, never the one of the machine. */
const WRITER = ['-c', 'user.name=Sam', '-c', 'user.email=sam@example.test'];

function git(folder, ...args) {
    return run('git', ['-C', folder, ...args]);
}

/** The file of a request in the copy of who writes from elsewhere. */
async function requestFile(copy, request) {
    const { stdout } = await git(copy, 'grep', '-l', `name: ${request}`);

    return join(copy, stdout.split('\n')[0]);
}

/** Rewrites the file of a request in the other copy and shares it. */
async function writeElsewhere(root, request, [pattern, replacement]) {
    const copy = join(root, 'elsewhere');
    const file = await requestFile(copy, request);
    const text = await readFile(file, 'utf8');

    await writeFile(file, text.replace(pattern, replacement));
    await git(copy, ...WRITER, 'commit', '-a', '-m', `update item ${request}`);
    await git(copy, 'push');
}

/**
 * A shared copy of the origin of the sandbox, in a folder of its own: what an origin added by
 * its address reaches, with no network in between. The request the picture is about reads as one
 * written by hand, without the trace of the import that seeded it.
 */
export async function shareOrigin({ repoRoot, root }, { request }) {
    const bare = join(root, 'shared');

    await run('git', ['clone', '--bare', repoRoot, bare]);
    await run('git', ['clone', bare, join(root, 'elsewhere')]);
    await writeElsewhere(root, request, [/^origin:\n(?: .*\n)+/mu, '']);

    return pathToFileURL(bare).href;
}

/** Another person changes the address of a request and shares it before the window does. */
export function changeUrlElsewhere({ root }, { request, url }) {
    return writeElsewhere(root, request, [/^(\s*url: ).*$/mu, `$1${url}`]);
}
