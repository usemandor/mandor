import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { createEnvironment } from '@mandor/schema';
import {
    connectionFile,
    contentHashOf,
    createConnection,
    docsDir,
    environmentFile,
    writeEnvironment,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

const SENTINEL = 'sentinel-secret-value-7f3a';

const unreadableList = z.object({
    unreadable: z
        .array(z.object({ file: z.string(), name: z.string().optional(), reason: z.string() }))
        .optional(),
});

/** A secret a person left in a file by hand: the app writes none, the file can still hold one. */
async function leakyEnvironment(): Promise<void> {
    const file = environmentFile(fixture.root, WORKSPACE, 'leaky');

    await writeEnvironment(
        fixture.root,
        WORKSPACE,
        createEnvironment({
            id: 'leaky',
            name: 'Leaky',
            variables: [{ name: 'apiKey', value: SENTINEL, enabled: true, secret: false }],
        }),
    );
    await writeFile(file, (await readFile(file, 'utf8')).replace('secret: false', 'secret: true'));
}

describe('reading what a workspace holds beside its collections', () => {
    it('lists the workspaces of both apps with their app and origin', async () => {
        const listed = await session.json(
            'list_workspaces',
            {},
            z.object({
                workspaces: z.array(
                    z.object({ id: z.string(), app: z.string(), origin: z.string() }),
                ),
            }),
        );

        expect(listed.workspaces).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ id: WORKSPACE, app: 'request', origin: 'Local' }),
                expect.objectContaining({ id: 'chat', app: 'realtime', origin: 'Local' }),
            ]),
        );
    });

    it('lists environments with the value of each plain variable and the name of each secret', async () => {
        const answer = await session.call('list_environments', { workspace: 'Payments' });

        expect(JSON.parse(answer.text)).toMatchObject({
            environments: [
                {
                    id: 'local',
                    variables: [
                        { name: 'baseUrl', value: fixture.origin, enabled: true },
                        { name: 'token', secret: true, enabled: true },
                    ],
                },
            ],
        });
        expect(answer.text).not.toContain('"value":""');
    });

    /** The one promise about secrets: a value marked secret never reaches the agent. */
    it('never hands out the value of a secret, even one a file holds', async () => {
        await leakyEnvironment();

        const answer = await session.call('list_environments', { workspace: WORKSPACE });

        expect(answer.isError).toBe(false);
        expect(answer.text).toContain('apiKey');
        expect(answer.text).not.toContain(SENTINEL);
    });

    it('lists the connections of Realtime, each with the hash of its file', async () => {
        await createConnection(fixture.realtimeRoot, 'chat', {
            id: 'live',
            name: 'Live',
            url: 'wss://chat.test/socket',
        });

        const text = await readFile(connectionFile(fixture.realtimeRoot, 'chat', 'live'), 'utf8');

        expect(
            JSON.parse((await session.call('list_connections', { workspace: 'Chat' })).text),
        ).toEqual({
            connections: [
                {
                    id: 'chat/live',
                    hash: contentHashOf(text),
                    connection: expect.objectContaining({
                        name: 'Live',
                        url: 'wss://chat.test/socket',
                    }) as unknown,
                },
            ],
        });
    });

    it('names the environment file it could not read, and why, without quoting it', async () => {
        const text = `name: Broken\nvariables: [\n  apiKey: "x" ${SENTINEL}\n`;

        await writeFile(environmentFile(fixture.root, WORKSPACE, 'broken'), text);

        const { unreadable } = await session.json(
            'list_environments',
            { workspace: 'Payments' },
            unreadableList,
        );

        expect(unreadable).toHaveLength(1);
        expect(unreadable?.[0]?.file).toMatch(/\/broken\.yaml$/u);
        expect(JSON.stringify(unreadable)).not.toContain(SENTINEL);
    });

    it('names the connection file it could not read', async () => {
        await createConnection(fixture.realtimeRoot, 'chat', {
            id: 'live',
            name: 'Live',
            url: 'wss://chat.test/socket',
        });
        await writeFile(
            connectionFile(fixture.realtimeRoot, 'chat', 'broken'),
            'name: Broken\nurl: 7\n',
        );

        const { unreadable } = await session.json(
            'list_connections',
            { workspace: 'Chat' },
            unreadableList,
        );

        expect(unreadable).toHaveLength(1);
        expect(unreadable?.[0]?.file).toMatch(/\/broken\.yaml$/u);
        expect(unreadable?.[0]?.name).toBe('Broken');
        expect(unreadable?.[0]?.reason).toContain('url');
    });

    it('refuses connections of a Request workspace, saying what it holds', async () => {
        const answer = await session.call('list_connections', { workspace: 'Payments' });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('holds requests');
    });

    /** The title is the one the app shows: the front matter's, or else the name of the file. */
    it('lists the docs of a workspace with their titles and reads one', async () => {
        const guide = '---\ntitle: Paying\n---\n\nHow to pay.\n';

        await mkdir(docsDir(fixture.root, WORKSPACE), { recursive: true });
        await writeFile(join(docsDir(fixture.root, WORKSPACE), 'guide.md'), guide);
        await writeFile(join(docsDir(fixture.root, WORKSPACE), 'notes.md'), 'Plain.\n');

        expect(
            JSON.parse((await session.call('list_docs', { workspace: 'Payments' })).text),
        ).toEqual({
            id: `${WORKSPACE}/_docs`,
            docs: [
                {
                    id: `${WORKSPACE}/_docs/notes.md`,
                    name: 'notes.md',
                    title: 'notes',
                    hash: contentHashOf('Plain.\n'),
                },
                {
                    id: `${WORKSPACE}/_docs/guide.md`,
                    name: 'guide.md',
                    title: 'Paying',
                    hash: contentHashOf(guide),
                },
            ],
        });
        expect(
            JSON.parse(
                (await session.call('get_doc', { workspace: 'Payments', name: 'guide.md' })).text,
            ),
        ).toEqual({ name: 'guide.md', title: 'Paying', hash: contentHashOf(guide), text: guide });
    });

    it('names the docs there are, and no folder of the machine, for one that is not', async () => {
        await mkdir(docsDir(fixture.root, WORKSPACE), { recursive: true });
        await writeFile(join(docsDir(fixture.root, WORKSPACE), 'guide.md'), 'Plain.\n');

        const answer = await session.call('get_doc', { workspace: 'Payments', name: 'nope.md' });

        expect(answer.isError).toBe(true);
        expect(answer.text).toBe(
            'There is no doc named "nope.md" in this workspace. Its docs are: guide.md.',
        );
    });

    it('says a workspace has no docs when it has none', async () => {
        const answer = await session.call('get_doc', { workspace: 'Payments', name: 'nope.md' });

        expect(answer.text).toContain('It has no docs.');
        expect(answer.text).not.toContain(fixture.root);
    });

    it('names the workspaces there are when it is handed one that is not', async () => {
        const answer = await session.call('list_docs', { workspace: 'Nope' });

        expect(answer.isError).toBe(true);
        expect(answer.text).toContain('list_workspaces');
    });
});
