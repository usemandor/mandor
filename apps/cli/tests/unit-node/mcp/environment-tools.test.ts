import { readFile, writeFile } from 'node:fs/promises';

import { environmentFile, listEnvironments } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { changedVariables } from '../../../src/mcp/variable-change.js';
import { type CliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { lastCommit, type McpSession, startMcpSession } from '../support/mcp-session.js';

const HASHED = z.object({ id: z.string(), hash: z.string() });
const LISTED = z.object({
    environments: z.array(HASHED.extend({ name: z.string() }).loose()),
});

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

async function onDisk(id: string) {
    const { environments } = await listEnvironments(fixture.root, WORKSPACE);
    const found = environments.find((environment) => environment.id === id);

    if (found === undefined) {
        throw new Error(`no environment ${id}`);
    }

    return found;
}

function fileOf(id: string): Promise<string> {
    return readFile(environmentFile(fixture.root, WORKSPACE, id), 'utf8');
}

async function localHash(): Promise<string> {
    const { environments } = await session.json(
        'list_environments',
        { workspace: WORKSPACE },
        LISTED,
    );
    const local = environments.find(({ id }) => id === 'local');

    return local?.hash ?? '';
}

describe('the environments an agent writes', () => {
    it('makes one with a plain variable and a secret by its name', async () => {
        const made = await session.json(
            'create_environment',
            {
                workspace: WORKSPACE,
                name: 'Staging',
                variables: [
                    { name: 'baseUrl', value: 'https://staging.example' },
                    { name: 'apiKey', secret: true },
                ],
            },
            HASHED,
        );

        expect(await onDisk(made.id)).toEqual({
            id: made.id,
            name: 'Staging',
            variables: [
                {
                    name: 'baseUrl',
                    value: 'https://staging.example',
                    enabled: true,
                    secret: false,
                },
                { name: 'apiKey', value: '', enabled: true, secret: true },
            ],
        });
        expect(lastCommit(fixture.root)).toBe('create environment Staging');
    });

    it('refuses the value of a secret before anything is written', async () => {
        const answer = await session.refusal('create_environment', {
            workspace: WORKSPACE,
            name: 'Staging',
            variables: [{ name: 'apiKey', value: 'hunter2', secret: true }],
        });

        expect(answer).toContain('without a value');
        expect(answer).not.toContain('hunter2');
        expect((await listEnvironments(fixture.root, WORKSPACE)).environments).toHaveLength(1);
    });

    it('changes some variables by name and keeps the rest', async () => {
        const written = await session.json(
            'update_environment',
            {
                workspace: WORKSPACE,
                environment: 'Local',
                expectedHash: await localHash(),
                name: 'Laptop',
                set: [
                    { name: 'version', value: 'v2' },
                    { name: 'baseUrl', enabled: false },
                ],
            },
            HASHED,
        );

        expect(await onDisk('local')).toEqual({
            id: 'local',
            name: 'Laptop',
            variables: [
                { name: 'baseUrl', value: fixture.origin, enabled: false, secret: false },
                { name: 'token', value: '', enabled: true, secret: true },
                { name: 'version', value: 'v2', enabled: true, secret: false },
            ],
        });
        expect(written.hash).toBe(await localHash());
        expect(lastCommit(fixture.root)).toBe('update environment Laptop');
    });

    it.each([
        ['a value for a secret', { set: [{ name: 'token', value: 'hunter2' }] }, 'without a value'],
        ['taking the mark off', { set: [{ name: 'token', secret: false }] }, 'mark off'],
        [
            'marking a value the history holds',
            { set: [{ name: 'baseUrl', secret: true }] },
            'keeps',
        ],
        ['removing a name it lacks', { remove: ['nothing'] }, 'none to remove'],
    ])('refuses %s, and writes nothing', async (_what, change, said) => {
        const before = await fileOf('local');
        const answer = await session.refusal('update_environment', {
            workspace: WORKSPACE,
            environment: 'local',
            expectedHash: await localHash(),
            ...change,
        });

        expect(answer).toContain(said);
        expect(await fileOf('local')).toBe(before);
    });

    it('writes nothing over a file saved since it was read', async () => {
        const args = { workspace: WORKSPACE, environment: 'local', expectedHash: 'stale' };

        expect(await session.refusal('delete_environment', args)).toContain('changed since');
        expect((await onDisk('local')).name).toBe('Local');
    });

    it('takes one away', async () => {
        await session.json(
            'delete_environment',
            { workspace: WORKSPACE, environment: 'local', expectedHash: await localHash() },
            z.object({ deleted: z.literal('local') }),
        );

        expect((await listEnvironments(fixture.root, WORKSPACE)).environments).toEqual([]);
        expect(lastCommit(fixture.root)).toBe('delete environment Local');
    });

    it.each([
        ['a change of name', 'update_environment', { name: 'Laptop' }],
        [
            'a change of another variable',
            'update_environment',
            { set: [{ name: 'baseUrl', value: 'http://b.test' }] },
        ],
        ['taking it away', 'delete_environment', {}],
    ])('writes nothing over a secret typed by hand, not even %s', async (_what, tool, change) => {
        const file = environmentFile(fixture.root, WORKSPACE, 'local');
        const typed =
            'id: local\nname: Local\nvariables:\n  - name: token\n    value: typed-by-hand\n    enabled: true\n    secret: true\n';

        await writeFile(file, typed);

        const listed = await session.call('list_environments', { workspace: WORKSPACE });
        const answer = await session.refusal(tool, {
            workspace: WORKSPACE,
            environment: 'local',
            expectedHash: await localHash(),
            ...change,
        });

        expect(answer).toContain('"token"');
        expect(answer).toContain('open Mandor');
        expect(`${answer}${listed.text}`).not.toContain('typed-by-hand');
        expect(await readFile(file, 'utf8')).toBe(typed);
    });

    it('takes a name once', () => {
        expect(() => changedVariables([], [{ name: 'a' }], ['a'])).toThrow('twice');
    });
});
