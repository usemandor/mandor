import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server, type Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cloneOrigin } from '../../src/repo/clone-origin.js';
import { withoutIdentity, withoutInheritedConfig } from '../support/git-environment.js';

vi.mock('../../src/git/stall-after.js', () => ({ STALL_AFTER_SECONDS: 2 }));

/** A host that takes connections, and what has happened to the first one. */
type Host = {
    url: (scheme: string) => string;
    taken: Promise<Socket>;
    hungUp: Promise<undefined>;
};

let base: string;
const servers: Server[] = [];
const sockets = new Set<Socket>();

beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'mandor-stalled-'));
    withoutInheritedConfig(base);
    withoutIdentity();
});

afterEach(async () => {
    sockets.forEach((socket) => socket.destroy());
    sockets.clear();
    servers.splice(0).forEach((server) => server.close());
    vi.unstubAllEnvs();
    await rm(base, { force: true, maxRetries: 5, recursive: true });
});

async function hostThat(answers: (socket: Socket) => void): Promise<Host> {
    const taken = Promise.withResolvers<Socket>();
    const hungUp = Promise.withResolvers<undefined>();
    const server = createServer((socket) => {
        sockets.add(socket);
        socket.on('error', () => undefined);
        socket.on('close', () => {
            hungUp.resolve(undefined);
        });
        socket.once('data', () => {
            answers(socket);
            taken.resolve(socket);
        });
        socket.on('data', () => undefined);
    });

    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;

    return {
        url: (scheme) => `${scheme}://127.0.0.1:${String(port)}/team.git`,
        taken: taken.promise,
        hungUp: hungUp.promise,
    };
}

function silent(): void {
    // It takes what it is sent and says nothing back.
}

function bring(url: string, signal?: AbortSignal): Promise<void> {
    return cloneOrigin({ name: 'Team', root: join(base, 'copy') }, { url, signal });
}

describe('a transfer that stops', { timeout: 30_000 }, () => {
    it('is given up by git itself, and nothing stays connected', async () => {
        const host = await hostThat(silent);

        await expect(bring(host.url('http'))).rejects.toThrow();
        await expect(host.hungUp).resolves.toBeUndefined();
    });

    /** Git is ended at once; the helper it talks to the host through is bounded by the stall. */
    it('leaves no helper waiting on the host once the call was cancelled', async () => {
        const host = await hostThat(silent);
        const controller = new AbortController();
        const refused = expect(bring(host.url('http'), controller.signal)).rejects.toThrow();

        await host.taken;
        controller.abort();

        await refused;
        await expect(host.hungUp).resolves.toBeUndefined();
    });

    it('is not one that is slow and still advances', async () => {
        let sent = 0;
        const enough = Promise.withResolvers<undefined>();
        const host = await hostThat((socket) => {
            socket.write(
                'HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n',
            );

            // timing-policy: a slow host is one that sends a little at a time.
            const beat = setInterval(() => {
                socket.write('x');
                sent += 1;

                if (sent === 24) {
                    enough.resolve(undefined);
                }
            }, 250);

            socket.on('close', () => {
                clearInterval(beat);
            });
        });
        const controller = new AbortController();
        let ended = false;
        const copy = bring(host.url('http'), controller.signal).finally(() => {
            ended = true;
        });
        const refused = expect(copy).rejects.toThrow();
        const socket = await host.taken;

        // Six seconds of it, three times what a stopped transfer is given.
        await enough.promise;

        expect({ ended, hungUp: socket.destroyed }).toEqual({ ended: false, hungUp: false });

        controller.abort();
        await refused;
        socket.destroy();
    });
});

/** An ssh that writes down how it was called and connects nowhere. */
async function fakeSsh(): Promise<string> {
    const bin = join(base, 'bin');
    const calls = join(base, 'ssh-calls');

    await mkdir(bin);
    await writeFile(join(bin, 'ssh'), `#!/bin/sh\necho "$@" >> '${calls}'\nexit 1\n`);
    await chmod(join(bin, 'ssh'), 0o755);
    vi.stubEnv('PATH', `${bin}${delimiter}${process.env['PATH'] ?? ''}`);

    return calls;
}

// skip-policy: Git for Windows puts its own ssh ahead of any on the PATH.
describe.skipIf(process.platform === 'win32')('a host reached over ssh', () => {
    it('is given a time to answer, and is asked whether it is still there', async () => {
        const calls = await fakeSsh();

        await expect(bring('git@example.test:team.git')).rejects.toThrow();

        const asked = await readFile(calls, 'utf8');

        expect(asked).toContain('-o ConnectTimeout=2 ');
        expect(asked).toContain('-o ServerAliveInterval=1 -o ServerAliveCountMax=4 ');
    });

    it('is reached with the command the person set for ssh, as it is', async () => {
        const calls = await fakeSsh();

        // Written by hand, as the person does: a call of git from here may not set it.
        await writeFile(
            join(base, 'no-global-config'),
            '[core]\n\tsshCommand = ssh -o Theirs=yes\n',
        );
        await expect(bring('ssh://git@example.test/team.git')).rejects.toThrow();

        const asked = await readFile(calls, 'utf8');

        expect(asked).toContain('-o Theirs=yes');
        expect(asked).not.toContain('ConnectTimeout');
    });
});
