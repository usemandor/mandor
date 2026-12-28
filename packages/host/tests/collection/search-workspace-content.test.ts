import { mkdirSync, rmSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { searchWorkspaceContent } from '../../src/collection/search-workspace-content.js';
import { limitsInForce, setLimitsInForce } from '../../src/limits/limits-in-force.js';

let root = '';

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-search-'));
});

/** An answer that found no line and left nothing out. */
const NOTHING = { hits: [], skipped: 0, truncated: false };

afterEach(async () => {
    setLimitsInForce(null);
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

async function write(path: string, text: string): Promise<string> {
    const file = join(root, 'workspaces', 'api', path);

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text, 'utf8');

    return file;
}

function search(query: string) {
    return searchWorkspaceContent(root, { repo: 'local', workspaceId: 'api', query });
}

describe('searching the content of a workspace', () => {
    it('finds the line of a doc and of an item, whatever the case of the query', async () => {
        await write('docs/intro.md', '# Intro\nthe Token goes here\n');
        await write('collections/login.yaml', 'name: login\nurl: /token\n');

        const { hits } = await search('TOKEN');

        expect(hits).toEqual(
            expect.arrayContaining([
                { line: 2, resource: 'mandor://local/api/doc/intro.md', source: 'doc' },
                { line: 2, resource: 'mandor://local/api/item/login', source: 'item' },
            ]),
        );
        expect(hits).toHaveLength(2);
    });

    it('names a doc inside a folder by its file, the way every link does', async () => {
        await write('docs/guias/api/deep.md', 'token\n');

        await expect(search('token')).resolves.toMatchObject({
            hits: [{ line: 1, resource: 'mandor://local/api/doc/deep.md', source: 'doc' }],
        });
    });

    /** The editor opens a doc on its body, so a line number counts from there and not from the title. */
    it('counts the lines of a doc from its body, and never finds the title it keeps in front', async () => {
        await write(
            'docs/k3m9x2q7a4bd.md',
            '---\ntitle: Token guide\n---\n# Intro\nthe Token goes here\n',
        );

        const { hits } = await search('token');

        expect(hits).toEqual([
            { line: 2, resource: 'mandor://local/api/doc/k3m9x2q7a4bd.md', source: 'doc' },
        ]);
    });

    it('finds a collection and a folder in their settings, never as an item', async () => {
        await write('collections/auth/collection.yaml', 'description: the token\n');
        await write('collections/auth/login/folder.yaml', 'variables:\n  - name: token\n');

        const { hits } = await search('token');

        expect(hits).toEqual(
            expect.arrayContaining([
                { line: 1, resource: 'mandor://local/api/folder/auth', source: 'folder' },
                { line: 2, resource: 'mandor://local/api/folder/auth/login', source: 'folder' },
            ]),
        );
        expect(hits).toHaveLength(2);
    });

    it('leaves out what the window cannot open: stray settings, environments, local state', async () => {
        await write('collections/auth/folder.yaml', 'name: token\n');
        await write('collections/collections.yaml', 'order: [token]\n');
        await write('environments/prod.yaml', 'token: x\n');
        await write('.mandor/state.yaml', 'token: x\n');

        await expect(search('token')).resolves.toEqual(NOTHING);
    });

    it('skips a file past the size it searches, and says how many it skipped', async () => {
        await write('docs/huge.md', `token\n${'x'.repeat(1024 * 1024)}`);
        await write('docs/heavy.md', `token\n${'x'.repeat(1024 * 1024)}`);

        await expect(search('token')).resolves.toEqual({ ...NOTHING, skipped: 2 });
    });

    it('searches a larger file once the size is raised', async () => {
        await write('docs/huge.md', `token\n${'x'.repeat(1024 * 1024)}`);
        setLimitsInForce({ ...limitsInForce(), searchFileMb: 5 });

        await expect(search('token')).resolves.toMatchObject({ hits: [{ line: 1 }], skipped: 0 });
    });

    /**
     * A repo that came from elsewhere could point a link at any folder of the machine. A junction
     * is the link Windows lets anyone make; elsewhere the kind is ignored and a plain link is made.
     */
    it('does not follow a link out of the workspace', async () => {
        const outside = join(root, 'secrets');

        await mkdir(outside);
        await writeFile(join(outside, 'secret.md'), 'token: the one of the machine\n', 'utf8');
        await mkdir(join(root, 'workspaces', 'api', 'docs'), { recursive: true });
        await symlink(outside, join(root, 'workspaces', 'api', 'docs', 'leak'), 'junction');

        await expect(search('token')).resolves.toEqual(NOTHING);
    });

    it('stops once it holds as many lines as it lists, and says it cut', async () => {
        await write('docs/many.md', Array.from({ length: 800 }, () => 'token').join('\n'));

        const found = await search('token');

        expect(found.hits).toHaveLength(500);
        expect(found.truncated).toBe(true);
    });

    it('lists more lines once the number of results is raised', async () => {
        await write('docs/many.md', Array.from({ length: 800 }, () => 'token').join('\n'));
        setLimitsInForce({ ...limitsInForce(), searchResults: 1000 });

        const found = await search('token');

        expect(found.hits).toHaveLength(800);
        expect(found.truncated).toBe(false);
    });

    it('says it cut when files are left unread, however many lines the last one had', async () => {
        const files = Array.from({ length: 20 }, (_, at) =>
            write(`docs/n${String(at)}.md`, 'token'),
        );

        await Promise.all(files);
        setLimitsInForce({ ...limitsInForce(), searchResults: 16 });

        await expect(search('token')).resolves.toMatchObject({ truncated: true });
    });
});

/**
 * The search asks its signal before each entry it lists and each file it opens: the one place a
 * test can change the disk between a listing and what it listed. The first ask comes before the
 * workspace is listed, the second once its entries are known.
 */
describe('a disk that changes while the search runs', () => {
    function searchWhile(ask: number, change: () => void) {
        const { signal } = new AbortController();
        let asks = 0;

        vi.spyOn(signal, 'throwIfAborted').mockImplementation(() => {
            asks += 1;

            if (asks === ask) {
                change();
            }
        });

        return searchWorkspaceContent(root, {
            repo: 'local',
            workspaceId: 'api',
            query: 'token',
            signal,
        });
    }

    const KEPT = { line: 1, resource: 'mandor://local/api/doc/kept.md', source: 'doc' };

    it('takes no line from a folder deleted before it was listed', async () => {
        await write('docs/kept.md', 'token\n');
        await write('collections/login.yaml', 'url: /token\n');

        const found = searchWhile(2, () => {
            rmSync(join(root, 'workspaces', 'api', 'collections'), {
                recursive: true,
                maxRetries: 10,
            });
        });

        await expect(found).resolves.toEqual({ ...NOTHING, hits: [KEPT] });
    });

    // With only docs: the workspace, its `docs`, that folder, and then each of its two files.
    it('takes no line from a file deleted after it was listed', async () => {
        await write('docs/kept.md', 'token\n');
        const gone = await write('docs/gone.md', 'token\n');

        const found = searchWhile(4, () => {
            rmSync(gone);
        });

        await expect(found).resolves.toEqual({ ...NOTHING, hits: [KEPT] });
    });

    it('still fails for any other reason a listed file cannot be read', async () => {
        const broken = await write('docs/broken.md', 'token\n');

        const found = searchWhile(4, () => {
            rmSync(broken);
            mkdirSync(broken);
        });

        await expect(found).rejects.toThrow('EISDIR');
    });
});
