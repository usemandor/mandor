import { readFile, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { cloneRepo } from '../../src/repo/clone-repo.js';
import { fetchRemote } from '../../src/repo/fetch-remote.js';

import { publishedRepos } from '../support/remote.js';

const TOKEN = 'CLAVE-secreta';

const AUTHORIZATION = `Basic ${Buffer.from(`ana:${TOKEN}`, 'utf8').toString('base64')}`;

const published = publishedRepos();

let server: Server | undefined;

afterEach(() => {
    server?.close();
    server?.closeAllConnections();
    server = undefined;
});

/** A host that serves a bare repo as plain files, and only to the user and password of one person. */
function hosting(bare: string): Promise<string> {
    server = createServer((request, response) => {
        const path = new URL(request.url ?? '/', 'http://host').pathname.replace('/team.git/', '');

        if (request.headers.authorization !== AUTHORIZATION) {
            response.writeHead(401, { 'www-authenticate': 'Basic realm="team"' }).end();

            return;
        }

        readFile(join(bare, path)).then(
            (body) => response.writeHead(200).end(body),
            () => response.writeHead(404).end(),
        );
    });

    return new Promise((resolve) => {
        server?.listen(0, '127.0.0.1', () => {
            const { port } = server?.address() as AddressInfo;

            resolve(`http://ana@127.0.0.1:${String(port)}/team.git`);
        });
    });
}

describe('an address that names its user', () => {
    it('clones and fetches with that user, and keeps the password off the disk', async () => {
        const repo = await published();
        const dest = join(repo.base, 'cloned');

        await run(['update-server-info'], repo.remote);

        const url = await hosting(repo.remote);

        await cloneRepo({ url, token: TOKEN }, dest);
        await fetchRemote(dest, { url, token: TOKEN });

        const config = await readFile(join(dest, '.git', 'config'), 'utf8');

        expect(config).toContain(`url = ${url}`);
        expect(config).not.toContain(TOKEN);
        expect(config).not.toContain(AUTHORIZATION);
        await rm(dest, { force: true, recursive: true, maxRetries: 10 });
    });

    it('fails without repeating the password', async () => {
        const repo = await published();
        const url = await hosting(repo.remote);

        const failure: unknown = await cloneRepo(
            { url, token: 'otra-clave' },
            join(repo.base, 'cloned'),
        ).catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(Error);
        expect((failure as Error).message).not.toContain('otra-clave');
    });
});
