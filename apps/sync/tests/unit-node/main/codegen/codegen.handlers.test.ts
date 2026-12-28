import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { closeRepo } from '@mandor/host/testing';
import { CHANNELS } from '@mandor/ipc';
import { createRequestItem, createSendableItem } from '@mandor/schema';
import { grantLocalFile } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { codeOf, payload, useCodegenHarness } from './support/codegen-harness.js';

const CHANNEL_LIST = [CHANNELS.codegenFromCurl, CHANNELS.codegenSnippet];
const harness = useCodegenHarness();

describe('the channels of codegen', () => {
    it('registers both channels and removes them all', () => {
        expect(harness.ipc().registered()).toEqual(CHANNEL_LIST);

        harness.dispose();

        expect(harness.ipc().registered()).toEqual([]);
    });

    it('refuses what the contract does not describe, on both channels', async () => {
        for (const channel of CHANNEL_LIST) {
            expect(await harness.ipc().call(channel, { nonsense: true })).toMatchObject({
                ok: false,
                error: { code: 'bad-request' },
            });
        }
    });
});

describe('reading a curl command', () => {
    it('answers the request with the credential as it was written', async () => {
        const answer = await harness.ipc().call(CHANNELS.codegenFromCurl, {
            text: "curl https://x.test -H 'Authorization: Bearer abc'",
        });

        expect(answer).toMatchObject({
            ok: true,
            value: {
                kind: 'parsed',
                request: {
                    url: 'https://x.test',
                    headers: [{ key: 'Authorization', value: 'Bearer abc', enabled: true }],
                },
            },
        });
    });

    it('answers a command with no url as invalid, not as a failure', async () => {
        expect(await harness.ipc().call(CHANNELS.codegenFromCurl, { text: 'curl' })).toEqual({
            ok: true,
            value: { kind: 'invalid', reason: 'noUrl' },
        });
    });
});

describe('writing a request as code', () => {
    it('says which file a binary body left out of the snippet', async () => {
        const { leftOutFile } = await codeOf(
            harness.ipc(),
            { method: 'PUT', url: 'http://api.test/', body: { type: 'binary', file: 'a/b.png' } },
            'curl',
        );

        expect(leftOutFile).toBe('a/b.png');
    });

    it('names the file chosen on this computer for the request, never where it is', async () => {
        const local = { id: 'f1' };
        const fields = [{ enabled: true, key: 'photo', value: '', kind: 'file', local } as const];
        const path = join(harness.root(), 'private-folder', 'tea.png');

        await grantLocalFile(harness.root(), {
            workspaceId: 'payments',
            itemPath: 'orders/list',
            id: 'f1',
            path,
        });

        const { code } = await codeOf(
            harness.ipc(),
            { method: 'POST', url: 'http://api.test/', body: { type: 'form', fields } },
            'curl',
        );

        expect(code).toContain('tea.png');
        expect(code).not.toContain('private-folder');
    });

    it.each([
        ['digest', { type: 'digest', username: 'ada', password: 'x' }],
        ['awsv4', { type: 'awsv4', accessKeyId: 'id', secretAccessKey: 'key' }],
    ] as const)(
        'says that a %s auth is not in the code: only the send applies it',
        async (scheme, auth) => {
            const { leftOutAuth } = await codeOf(
                harness.ipc(),
                { url: 'http://api.test/', auth },
                'curl',
            );

            expect(leftOutAuth).toBe(scheme);
        },
    );

    it('leaves nothing to say about an auth the code carries', async () => {
        const { leftOutAuth } = await codeOf(
            harness.ipc(),
            { url: 'http://api.test/', auth: { type: 'bearer', token: 'abc' } },
            'curl',
        );

        expect(leftOutAuth).toBeNull();
    });

    it('asks curl to skip the certificate check when the request does', async () => {
        const base = createRequestItem({ name: 'Orders' });
        const { code } = await codeOf(
            harness.ipc(),
            { url: 'https://api.test/', settings: { ...base.settings, validateTls: false } },
            'curl',
        );

        expect(code).toMatch(/--insecure|\s-k\s/);
    });

    it('leaves out of curl what the app does by default, since the request never said it', async () => {
        const { code } = await codeOf(harness.ipc(), { url: 'https://api.test/' }, 'curl');

        expect(code).toBe("curl --url 'https://api.test/'");
    });

    it('writes python as a call to requests', async () => {
        const { code } = await codeOf(
            harness.ipc(),
            { url: 'http://api.test/' },
            'python-requests',
        );

        expect(code).toContain('requests.');
    });

    it('writes the headers the folders of the request add, resolved, as a send does', async () => {
        const folder = join(harness.root(), 'workspaces', 'payments', 'collections', 'orders');

        await mkdir(folder, { recursive: true });
        await writeFile(
            join(folder, 'collection.yaml'),
            [
                'name: Orders',
                'headers:',
                '  - key: X-Team',
                '    value: "{{baseUrl}}"',
                '    enabled: true',
                '',
            ].join('\n'),
            'utf8',
        );

        const { code } = await codeOf(harness.ipc(), { url: 'http://api.test/' }, 'curl');

        expect(code).toContain('X-Team: http://api.test');
    });

    it('writes a variable nobody defined as the text it was written', async () => {
        const { code } = await codeOf(
            harness.ipc(),
            { url: 'http://api.test/{{nowhere}}' },
            'curl',
        );

        expect(code).toContain('nowhere');
    });

    it('writes a GraphQL request as the send leaves: a POST of JSON that accepts GraphQL', async () => {
        const graphql = createSendableItem({ kind: 'graphql', name: 'Orders' });
        const answer = await harness.ipc().call(CHANNELS.codegenSnippet, {
            ...payload({}),
            target: 'curl',
            request: {
                ...graphql,
                graphql: { query: '{ orders {\n  id } }', variables: '' },
                url: 'http://api.test/graphql',
            },
        });

        expect(answer).toMatchObject({ ok: true });
        // curl says POST by carrying a body: the operation travels as `--data-raw`.
        expect(JSON.stringify(answer)).toContain('--data-raw');
        expect(JSON.stringify(answer)).toContain('application/json');
        expect(JSON.stringify(answer)).toContain('application/graphql-response+json');
        expect(JSON.stringify(answer)).toContain('{orders{id}}');
    });

    it('refuses a GraphQL body a send would refuse', async () => {
        const graphql = createSendableItem({ kind: 'graphql', name: 'Orders' });
        const answer = await harness.ipc().call(CHANNELS.codegenSnippet, {
            ...payload({}),
            request: {
                ...graphql,
                graphql: { query: 'subscription { a }', variables: '' },
                url: 'http://api.test/',
            },
        });

        expect(answer).toMatchObject({
            ok: false,
            error: { code: 'graphql-subscription-over-http' },
        });
    });

    it('refuses while no origin is open', async () => {
        closeRepo();

        expect(
            await harness.ipc().call(CHANNELS.codegenSnippet, payload({ url: 'http://api.test/' })),
        ).toMatchObject({ ok: false });
    });
});
