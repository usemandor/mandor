import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { initRepo } from '@mandor/git';
import type { Workspace } from '@mandor/schema';
import { historyDir, historyFileName, loadRepo, readWorkspace } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const HASHED = z.object({ id: z.string(), hash: z.string() });
const LISTED = z.object({
    workspaces: z.array(z.record(z.string(), z.unknown()).and(HASHED)),
});

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

async function onDisk(root: string, id: string): Promise<Workspace> {
    const read = await readWorkspace(root, id);

    if (!read.ok) {
        throw new Error('the file of the workspace cannot be read');
    }

    return read.value;
}

async function listed(id: string) {
    const { workspaces } = await session.json('list_workspaces', {}, LISTED);
    const found = workspaces.find((workspace) => workspace.id === id);

    if (found === undefined) {
        throw new Error(`${id} is not listed`);
    }

    return found;
}

describe('the workspaces an agent makes', () => {
    it.each([
        ['request', 'sync'],
        ['realtime', 'async'],
    ] as const)('makes one in the origin of %s, committed', async (app, kind) => {
        const root = app === 'request' ? fixture.root : fixture.realtimeRoot;
        const made = await session.json(
            'create_workspace',
            { origin: 'Local', app, name: 'Store API' },
            HASHED,
        );

        expect(await onDisk(root, made.id)).toEqual({ id: made.id, kind, name: 'Store API' });
        expect((await listed(made.id)).hash).toBe(made.hash);
        expect(lastCommit(root)).toBe('create workspace Store API');
    });

    it('refuses an origin that is not there, naming the ones that are', async () => {
        const args = { origin: 'Team', app: 'request', name: 'Store API' };

        expect(await session.refusal('create_workspace', args)).toContain('Local');
    });

    it('refuses a name no workspace may have, and writes nothing', async () => {
        const args = { origin: 'Local', app: 'request', name: '  ' };

        expect(await session.refusal('create_workspace', args)).toContain('not valid');
        expect((await loadRepo(fixture.root)).workspaces).toHaveLength(1);
    });

    it('keeps the two apps apart in a folder handed to the server', async () => {
        const handed = await startMcpSession(fixture.appData, { repos: [fixture.root] });
        const args = { origin: fixture.root, app: 'realtime', name: 'Events' };

        expect(await handed.refusal('create_workspace', args)).toContain('the other app');
        await handed.close();
    });

    it('names a folder handed to the server by the name in its mandor.yaml, and lists it', async () => {
        const handed = await startMcpSession(fixture.appData, { repos: [fixture.root] });
        const name = (await loadRepo(fixture.root)).repo?.name ?? '';
        const { origins } = await handed.json(
            'list_origins',
            {},
            z.object({ origins: z.array(z.record(z.string(), z.string())) }),
        );
        const made = await handed.json(
            'create_workspace',
            { origin: name, app: 'request', name: 'Store API' },
            HASHED,
        );

        expect(origins).toEqual([{ app: 'request', name, kind: 'folder', folder: fixture.root }]);
        expect((await onDisk(fixture.root, made.id)).name).toBe('Store API');
        await handed.close();
    });
});

describe('the changes an agent makes to a workspace', () => {
    const AUTH = { type: 'bearer', token: '{{token}}' };

    it('writes its name, auth and default environment in one commit', async () => {
        const { hash } = await listed(WORKSPACE);
        const written = await session.json(
            'update_workspace',
            { workspace: 'Payments', expectedHash: hash, name: 'Billing', auth: AUTH },
            HASHED,
        );

        expect(await onDisk(fixture.root, WORKSPACE)).toMatchObject({
            name: 'Billing',
            auth: AUTH,
            defaultEnvironment: 'local',
        });
        expect(await listed(WORKSPACE)).toMatchObject({ hash: written.hash, auth: AUTH });
        expect(lastCommit(fixture.root)).toBe('rename workspace Billing');
    });

    it('takes away with null what it sets, and names an environment by its name', async () => {
        const { hash } = await listed(WORKSPACE);
        const cleared = await session.json(
            'update_workspace',
            { workspace: WORKSPACE, expectedHash: hash, defaultEnvironment: null },
            HASHED,
        );

        expect((await onDisk(fixture.root, WORKSPACE)).defaultEnvironment).toBeUndefined();

        await session.json(
            'update_workspace',
            { workspace: WORKSPACE, expectedHash: cleared.hash, defaultEnvironment: 'Local' },
            HASHED,
        );

        expect((await onDisk(fixture.root, WORKSPACE)).defaultEnvironment).toBe('local');
    });

    it('writes nothing for an environment it does not have', async () => {
        const { hash } = await listed(WORKSPACE);
        const args = {
            workspace: WORKSPACE,
            expectedHash: hash,
            name: 'Billing',
            defaultEnvironment: 'staging',
        };

        expect(await session.refusal('update_workspace', args)).toContain('list_environments');
        expect((await onDisk(fixture.root, WORKSPACE)).name).toBe('Payments');
    });

    it('writes nothing over a file saved since it was read', async () => {
        const args = { workspace: WORKSPACE, expectedHash: 'stale', name: 'Billing' };

        expect(await session.refusal('update_workspace', args)).toContain('changed since');
        expect((await onDisk(fixture.root, WORKSPACE)).name).toBe('Payments');
    });
});

describe('the workspaces an agent takes away', () => {
    it('refuses unless the name is written again', async () => {
        const args = { workspace: WORKSPACE, confirmName: 'payments' };

        expect(await session.refusal('delete_workspace', args)).toContain('"Payments"');
        expect((await loadRepo(fixture.root)).workspaces).toHaveLength(1);
    });

    it('goes with the history of its sends, committed', async () => {
        const history = historyDir(fixture.root, WORKSPACE);
        const sent = historyFileName(
            '2026-09-01T00:00:00.000Z',
            '00000000-0000-4000-8000-000000000001',
        );

        await mkdir(history, { recursive: true });
        await writeFile(join(history, sent), 'torn: [');
        await session.json(
            'delete_workspace',
            { workspace: WORKSPACE, confirmName: 'Payments' },
            z.object({ deleted: z.literal(WORKSPACE) }),
        );

        expect((await loadRepo(fixture.root)).workspaces).toEqual([]);
        expect(await readdir(history).catch(() => [])).toEqual([]);
        expect(lastCommit(fixture.root)).toBe('delete workspace Payments');
    });
});
