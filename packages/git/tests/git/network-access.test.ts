import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { networkEnv } from '../../src/git/network-access.js';
import { remoteReachable } from '../../src/git/remote-reachable.js';

const TOKEN = 'glpat-secret-token';

/** Nobody asked for the call: neither a terminal nor a window may wait for an answer. */
const ASKS_NOBODY = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: '0', GIT_ASKPASS: '' };

function basic(user: string): string {
    return `Authorization: Basic ${Buffer.from(`${user}:${TOKEN}`, 'utf8').toString('base64')}`;
}

describe('what a network call of git is given', () => {
    it('carries a token as a header scoped to its own url', () => {
        const env = networkEnv({ url: 'https://git.example.test/team/api.git', token: TOKEN });

        expect(env).toEqual({
            ...ASKS_NOBODY,
            GIT_CONFIG_COUNT: '1',
            GIT_CONFIG_KEY_0: 'http.https://git.example.test/team/api.git.extraHeader',
            GIT_CONFIG_VALUE_0: basic('oauth2'),
        });
    });

    it.each([
        ['ana', 'ana'],
        ['ana%40empresa.com', 'ana@empresa.com'],
        ['50%zz', '50%zz'],
    ])('presents the token under the user %s of the address', (written, user) => {
        const env = networkEnv({
            url: `https://${written}@git.example.test/a.git`,
            token: TOKEN,
        });

        expect(env['GIT_CONFIG_VALUE_0']).toBe(basic(user));
    });

    it('scopes the header to the url without whatever the url was signed with', () => {
        const env = networkEnv({ url: 'https://ana:old@git.example.test/a.git', token: TOKEN });

        expect(env['GIT_CONFIG_KEY_0']).toBe('http.https://git.example.test/a.git.extraHeader');
    });

    it.each([
        ['an ssh url', 'git@git.example.test:team/api.git'],
        ['a path on disk', '/srv/git/api.git'],
        ['a file url', 'file:///srv/git/api.git'],
    ])('only forbids prompting for %s: the system has its own credentials', (_name, url) => {
        expect(networkEnv({ url, token: TOKEN })).toEqual(ASKS_NOBODY);
    });

    it('only forbids prompting when there is no token', () => {
        expect(networkEnv({ url: 'https://git.example.test/a.git' })).toEqual(ASKS_NOBODY);
        expect(networkEnv({ url: 'https://git.example.test/a.git', token: '' })).toEqual(
            ASKS_NOBODY,
        );
    });

    it('leaves the windows of the system open to whoever asked for the call', () => {
        expect(networkEnv({ url: 'https://git.example.test/a.git', attended: true })).toEqual({
            GIT_TERMINAL_PROMPT: '0',
        });
    });
});

let server: Server | undefined;

afterEach(() => {
    server?.close();
    server?.closeAllConnections();
    server = undefined;
});

/** A host that answers every call with one status, and the headers each call came with. */
function listening(seen: IncomingHttpHeaders[], status = 404): Promise<string> {
    server = createServer((request, response) => {
        seen.push(request.headers);
        response.writeHead(status, { 'www-authenticate': 'Basic realm="team"' }).end();
    });

    return new Promise((resolve) => {
        server?.listen(0, '127.0.0.1', () => {
            const { port } = server?.address() as AddressInfo;

            resolve(`http://127.0.0.1:${String(port)}/team/api.git`);
        });
    });
}

describe('the token on its way to a host', () => {
    it('reaches the host as a basic header, so it never had to be in the url', async () => {
        const seen: IncomingHttpHeaders[] = [];
        const url = await listening(seen);

        await expect(remoteReachable({ url, token: TOKEN })).rejects.toThrow();

        expect(seen.length).toBeGreaterThan(0);
        expect(seen[0]?.authorization).toBe(basic('oauth2').replace('Authorization: ', ''));
    });

    it('does not reach the host when nobody gave one', async () => {
        const seen: IncomingHttpHeaders[] = [];
        const url = await listening(seen);

        await expect(remoteReachable({ url })).rejects.toThrow();

        expect(seen[0]?.authorization).toBeUndefined();
    });

    it('never shows in the message of a failure', async () => {
        const url = await listening([]);
        const failure: unknown = await remoteReachable({ url, token: TOKEN }).catch(
            (error: unknown) => error,
        );

        expect((failure as Error).message).not.toContain(TOKEN);
    });
});

describe('a host that wants a login', () => {
    let dir = '';
    let notes = '';

    /** The person named an asker in their own config, which git runs in place of the terminal. */
    beforeEach(async () => {
        dir = await mkdtemp(join(tmpdir(), 'mandor-login-'));
        notes = join(dir, 'asked.txt');

        const asker = join(dir, 'asker.sh').replaceAll('\\', '/');

        await writeFile(asker, `#!/bin/sh\necho asked >> '${notes.replaceAll('\\', '/')}'\n`, {
            mode: 0o755,
        });
        await writeFile(join(dir, 'config'), `[core]\n\taskPass = ${asker}\n`);
        vi.stubEnv('GIT_CONFIG_GLOBAL', join(dir, 'config'));
        vi.stubEnv('GIT_CONFIG_SYSTEM', join(dir, 'no-system-config'));
    });

    afterEach(async () => {
        vi.unstubAllEnvs();
        await rm(dir, { force: true, recursive: true, maxRetries: 10 });
    });

    function asked(): Promise<boolean> {
        return readFile(notes, 'utf8').then(
            () => true,
            () => false,
        );
    }

    it('fails without asking when nobody asked for the call', async () => {
        const url = await listening([], 401);

        await expect(remoteReachable({ url })).rejects.toMatchObject({
            detail: expect.stringContaining('terminal prompts disabled') as string,
        });
        await expect(asked()).resolves.toBe(false);
    });

    it('asks whoever asked for the call', async () => {
        const url = await listening([], 401);

        await expect(remoteReachable({ url, attended: true })).rejects.toThrow();
        await expect(asked()).resolves.toBe(true);
    });
});
