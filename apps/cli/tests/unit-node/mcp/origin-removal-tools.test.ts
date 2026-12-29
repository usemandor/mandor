import { execFileSync } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { listOrigins, writeActiveOrigin, writeGlobals } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const WORKSPACES = z.object({
    workspaces: z.array(z.object({ name: z.string(), app: z.string() })),
});

const CHANGES = z.object({ changes: z.array(z.object({ id: z.string(), title: z.string() })) });

const HERE = { app: 'request', origin: 'Local' };

const TEAM = { app: 'request', origin: 'Team' };

let fixture: CliFixture;
let session: McpSession;
let userData: string;

function git(cwd: string, ...args: string[]): void {
    execFileSync('git', args, { cwd, stdio: 'pipe' });
}

async function names(): Promise<string[]> {
    const listed = await listOrigins(userData);

    return listed.map((origin) => origin.name);
}

async function workspaceNames(): Promise<string[]> {
    const { workspaces } = await session.json('list_workspaces', {}, WORKSPACES);
    const requests = workspaces.filter((workspace) => workspace.app === 'request');

    return requests.map((workspace) => workspace.name);
}

/** An origin of a server of this machine, added as the person would; answers its folder. */
async function addTeam(): Promise<string> {
    const server = join(dirname(fixture.appData), 'team.git');

    await mkdir(server, { recursive: true });
    git(server, 'init', '--bare', '-b', 'main');
    await session.call('add_origin', { app: 'request', name: 'Team', url: server });

    const listed = await listOrigins(userData);

    return listed.find((origin) => origin.name === 'Team')?.root ?? '';
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    userData = join(fixture.appData, '@mandor', 'sync');
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('emptying an origin for an agent', () => {
    it('asks for its exact name again', async () => {
        const before = await workspaceNames();
        const told = await session.refusal('empty_origin', { ...HERE, confirm: 'local' });

        expect(told).toContain('exact name');
        expect(await workspaceNames()).toEqual(before);
    });

    it('takes every workspace out, and restoring that change brings them all back', async () => {
        const before = await workspaceNames();

        await session.call('empty_origin', { ...HERE, confirm: 'Local' });

        const emptied = await workspaceNames();
        const { changes } = await session.json('list_changes', HERE, CHANGES);

        await session.call('restore_change', { ...HERE, change: changes[0]?.id });

        expect(emptied).toEqual([]);
        expect(changes[0]?.title).toBe('Empty the origin');
        expect(await workspaceNames()).toEqual(before);
    });
});

describe('emptying an origin that has global variables', () => {
    it('takes them too, and restoring that change brings them back', async () => {
        const file = join(fixture.root, 'globals.yaml');

        await writeGlobals(fixture.root, {
            variables: [{ name: 'host', value: 'x', enabled: true, secret: false }],
        });
        const before = await readFile(file, 'utf8');

        await session.call('empty_origin', { ...HERE, confirm: 'Local' });

        await expect(access(file)).rejects.toThrow('ENOENT');

        const { changes } = await session.json('list_changes', HERE, CHANGES);

        await session.call('restore_change', { ...HERE, change: changes[0]?.id });

        await expect(readFile(file, 'utf8')).resolves.toBe(before);
    });
});

describe('removing an origin for an agent', () => {
    it('takes off the list and off the disk one with nothing of its own', async () => {
        const root = await addTeam();

        await session.call('remove_origin', TEAM);

        expect(await names()).toEqual(['Local']);
        await expect(access(root)).rejects.toThrow('ENOENT');
    });

    it('never removes the local one', async () => {
        const told = await session.refusal('remove_origin', HERE);

        expect(told).toContain('local origin cannot be removed');
    });

    it('refuses while something in it is not synced, and says so', async () => {
        const root = await addTeam();

        await writeFile(join(root, 'mandor.yaml'), 'schema: 1\n# mine\n');

        const told = await session.refusal('remove_origin', TEAM);

        expect(told).toContain('not synced');
        expect(await names()).toContain('Team');
    });

    it('refuses the one open in the app', async () => {
        await addTeam();

        const [, team] = await listOrigins(userData);

        await writeActiveOrigin(userData, team?.id ?? '');

        const told = await session.refusal('remove_origin', TEAM);

        expect(told).toContain('open in the app');
    });
});
