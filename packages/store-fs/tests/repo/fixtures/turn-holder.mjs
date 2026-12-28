// A process that takes the turn of a repo, reads the number a file of it holds, blocks its own
// loop as a long piece of work does, and then writes the number plus one.
// Arguments: the repo, the file and the milliseconds. It says `holding` before it blocks.
import './from-sources.mjs';

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { inRepoTurn } = await import('../../../src/repo/in-repo-turn.ts');
const [root, name, blocked] = process.argv.slice(2);
const file = join(root, name);

await inRepoTurn(root, async () => {
    const count = Number(await readFile(file, 'utf8'));

    await new Promise((said) => process.send('holding', said));
    // No timer of this process runs meanwhile, the one that renews the claim included.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(blocked));
    await writeFile(file, String(count + 1));
});
process.disconnect();
