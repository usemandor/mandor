import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { cloneOrigin } from '../../src/repo/clone-origin.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { OriginForeignError } from '../../src/repo/origin-foreign-error.js';
import { withoutIdentity, withoutInheritedConfig } from '../support/git-environment.js';

let base: string;
let bare: string;
let url: string;

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-clone-origin-'));
    bare = join(base, 'remote.git');
    url = pathToFileURL(bare).toString();
    withoutInheritedConfig(base);
    withoutIdentity();
    await run(['init', '--bare', '-b', 'main', 'remote.git'], base);
});

afterEach(async () => {
    await rm(base, { force: true, maxRetries: 5, recursive: true });
});

describe('bringing an origin down', () => {
    it('starts an empty repository as a Mandor one, and publishes it', async () => {
        const root = join(base, 'copy');

        await cloneOrigin({ name: 'Team', root }, { url });

        expect(await readdir(root)).toContain('mandor.yaml');
        await expect(run(['rev-list', '--count', 'main'], bare)).resolves.toBe('1');
    });

    it('brings down a Mandor repository, and takes none of the private folder it carries', async () => {
        const other = join(base, 'other');
        const root = join(base, 'copy');

        await run(['clone', '--', url, 'other'], base);
        await writeFile(join(other, 'mandor.yaml'), 'name: Team\n', 'utf8');
        await mkdir(join(other, '.mandor'));
        await writeFile(join(other, '.mandor', 'planted.json'), '{}', 'utf8');
        await run(['add', '-A'], other);
        await run(
            [
                '-c',
                'user.name=Other',
                '-c',
                'user.email=other@mandor.local',
                'commit',
                '-m',
                'work',
            ],
            other,
        );
        await run(['push', 'origin', 'HEAD:main'], other);

        await cloneOrigin({ name: 'Team', root }, { url });

        await expect(readdir(root)).resolves.toEqual(['.git', 'mandor.yaml']);
        await expect(run(['ls-files'], root)).resolves.toBe('mandor.yaml');
        await expect(run(['status', '--porcelain'], root)).resolves.toBe('');
    });

    it('brings nothing of a repository that is not Mandor’s, and leaves no folder', async () => {
        const stranger = join(base, 'stranger');

        await run(['clone', '--', url, 'stranger'], base);
        await writeFile(join(stranger, 'README.md'), 'not ours\n', 'utf8');
        await commitAll(stranger, 'readme');
        await run(['push', 'origin', 'HEAD:main'], stranger);

        const copy = cloneOrigin({ name: 'Team', root: join(base, 'copy') }, { url });

        await expect(copy).rejects.toThrow(OriginForeignError);
        await expect(readdir(base)).resolves.not.toContain('copy');
        await expect(readdir(base)).resolves.not.toContain('copy.partial');
    });
});

describe('giving an origin up while it comes down', () => {
    /** A host that takes the connection and never says a word: git waits on it until told to stop. */
    it('ends the wait for a silent host at once and leaves no folder', async () => {
        const sockets = new Set<Socket>();
        let taken = 0;
        const host = createServer((socket) => {
            taken += 1;
            sockets.add(socket);
            socket.on('data', () => undefined);
            socket.on('error', () => undefined);
        });

        await new Promise<void>((resolve) => host.listen(0, '127.0.0.1', resolve));

        const address = host.address();
        const port = typeof address === 'object' && address !== null ? address.port : 0;
        const controller = new AbortController();
        const copy = cloneOrigin(
            { name: 'Team', root: join(base, 'copy') },
            { url: `https://127.0.0.1:${String(port)}/team.git`, signal: controller.signal },
        );
        const refused = expect(copy).rejects.toThrow();

        await expect.poll(() => taken, { timeout: 15_000 }).toBe(1);
        controller.abort();
        await refused;
        await expect(readdir(base)).resolves.toEqual(['remote.git']);

        // What git started to talk to the host may still hold its end of the connection.
        for (const socket of sockets) {
            socket.destroy();
        }

        await new Promise((resolve) => host.close(resolve));
    });

    it('brings nothing once given up', async () => {
        const root = join(base, 'copy');
        const copy = cloneOrigin({ name: 'Team', root }, { url, signal: AbortSignal.abort() });

        await expect(copy).rejects.toThrow();
        await expect(readdir(base)).resolves.toEqual(['remote.git']);
    });
});
