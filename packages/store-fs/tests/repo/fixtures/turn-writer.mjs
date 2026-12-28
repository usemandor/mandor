// A writer of its own process, as a server of agents is beside the app: it adds one to the
// number a file of the repo holds, as many times as asked, each time in the turn of the repo.
// Arguments: the repo, the file and the times. It says `ready`, waits for any message, and says
// `started` once its first number landed.
import './from-sources.mjs';

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { inRepoTurn } = await import('../../../src/repo/in-repo-turn.ts');
const [root, name, times] = process.argv.slice(2);
const file = join(root, name);

process.once('message', async () => {
    for (let done = 0; done < Number(times); done += 1) {
        await inRepoTurn(root, async () => {
            const count = Number(await readFile(file, 'utf8'));

            await writeFile(file, String(count + 1));
        });

        if (done === 0) {
            process.send('started');
        }
    }

    process.disconnect();
});

process.send('ready');
