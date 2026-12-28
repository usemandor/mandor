import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { fastForward } from '../../src/repo/fast-forward.js';
import { fetchRemote } from '../../src/repo/fetch-remote.js';
import { setHeldAside } from '../../src/repo/held-aside.js';
import { restoreAside } from '../../src/repo/keep-private.js';
import { status } from '../../src/repo/status.js';
import { withFixedIdentity } from '../support/git-environment.js';
import { cloneOf, publishedRepos, urlOf } from '../support/remote.js';
import { removeRepo, type Repo } from '../support/repo.js';

const published = publishedRepos();

const COPY = 'environments/prod copy.yaml';

const HELD = 'variables:\n  - name: TOKEN\n    value: tok_1\n    secret: true\n';
const THEIRS = 'variables:\n  - name: TOKEN\n    value: ""\n    secret: true\n';

let repo: Repo;
let mine: string;

beforeEach(async () => {
    withFixedIdentity();
    repo = await published();
    mine = await cloneOf(repo, 'mine');
});

afterEach(async () => {
    await removeRepo(repo);
});

async function write(root: string, path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text, 'utf8');
}

/** The other machine sends a file, and this one looks at the server. */
async function sent(path: string, text: string): Promise<void> {
    await write(repo.root, path, text);
    await run(['add', '--', path], repo.root);
    await run(['commit', '-q', '-m', 'theirs'], repo.root);
    await run(['push', '-q'], repo.root);
    await fetchRemote(mine, { url: urlOf(repo) });
}

function here(path: string): Promise<string> {
    return readFile(join(mine, path), 'utf8');
}

describe('readying a tree that only holds files with a secret for a move', () => {
    it('answers that something waits when another file is pending too', async () => {
        await write(mine, COPY, HELD);
        await write(mine, 'notes.txt', 'hola\n');

        await expect(setHeldAside(mine)).resolves.toBeNull();
    });

    it('has nothing to set aside in a clean tree', async () => {
        await expect(setHeldAside(mine)).resolves.toEqual(new Map());
    });

    it('leaves where it is a file the origin did not change', async () => {
        await sent('other.txt', 'a\n');
        await write(mine, COPY, HELD);

        await expect(setHeldAside(mine)).resolves.toEqual(new Map());
        await fastForward(mine);

        await expect(here(COPY)).resolves.toBe(HELD);
    });

    it('takes out of the way a file the origin adds, and puts it back', async () => {
        await sent(COPY, THEIRS);
        await write(mine, COPY, HELD);

        const aside = await setHeldAside(mine);

        await fastForward(mine);
        await expect(here(COPY)).resolves.toBe(THEIRS);
        await restoreAside(mine, aside ?? new Map());

        await expect(here(COPY)).resolves.toBe(HELD);
    });

    it('does the same with one the history holds, also when another program staged it', async () => {
        await sent(COPY, THEIRS);
        await fastForward(mine);
        await sent(COPY, `${THEIRS}# theirs\n`);
        await write(mine, COPY, HELD);
        await run(['add', '--', COPY], mine);

        const aside = await setHeldAside(mine);

        await fastForward(mine);
        await restoreAside(mine, aside ?? new Map());

        await expect(here(COPY)).resolves.toBe(HELD);
        expect((await status(mine)).staged).toEqual([]);
    });

    /** Half way through, what was taken out of the way is only in memory: it goes back. */
    it('puts back what it took when the tree cannot be cleared', async () => {
        await sent(COPY, THEIRS);
        await fastForward(mine);
        await sent(COPY, `${THEIRS}# theirs\n`);
        await write(mine, COPY, HELD);
        await write(mine, '.git/info/attributes', '*.yaml filter=broken\n');
        await appendFile(
            join(mine, '.git', 'config'),
            '[filter "broken"]\n\tclean = cat\n\tsmudge = false\n\trequired = true\n',
        );

        await expect(setHeldAside(mine)).rejects.toThrow('git-failed');

        await expect(here(COPY)).resolves.toBe(HELD);
    });
});
