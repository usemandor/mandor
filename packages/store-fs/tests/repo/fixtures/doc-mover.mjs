// The app moving docs, in a process of its own: it takes each doc named into a folder, one at a
// time, each in the turn of the repo, and writes it at the end of the folder's order. It writes the
// files itself, as the sources of the docs cannot be read by a bare Node. Arguments: the folder of
// the docs, the repo, the folder and the docs. It says `ready`, waits for any message, and says
// `started` once its first doc landed.
import './from-sources.mjs';

import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';

import { parse, stringify } from 'yaml';

const { inRepoTurn } = await import('../../../src/repo/in-repo-turn.ts');
const [root, docs, folder, ...names] = process.argv.slice(2);
const level = join(docs, folder, 'folder.yaml');

async function move(name) {
    await rename(join(docs, name), join(docs, folder, name));

    const written = parse(await readFile(level, 'utf8'));

    // A disk that is slow to write: whoever does not wait for the turn writes in between.
    await setTimeout(20);
    await writeFile(level, stringify({ ...written, order: [...written.order, name] }));
}

process.once('message', async () => {
    for (const [done, name] of names.entries()) {
        await inRepoTurn(root, () => move(name));

        if (done === 0) {
            process.send('started');
        }
    }

    process.disconnect();
});

process.send('ready');
