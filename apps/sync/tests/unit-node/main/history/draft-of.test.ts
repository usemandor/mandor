import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS, historyDraftResultSchema, type HistoryDraft, type Result } from '@mandor/ipc';
import { createSendableItem, type RequestItem, type SendableItem } from '@mandor/schema';
import { afterEach, describe, expect, it } from 'vitest';

import { filesOf, payload, startHarness, stopHarness, type Harness } from './history-harness.js';

/** A value with a space, a slash and a question mark: a URL writes it another way. */
const SECRET = 'tok en/42?secret';

let h: Harness;

afterEach(async () => {
    await stopHarness(h);
});

type Parts = Partial<RequestItem>;

async function start(secret: string = SECRET): Promise<void> {
    h = await startHarness(secret);
}

/** Sends a request of the workspace and answers what opening it again would give. */
async function reopened(parts: Parts, url = '{{baseUrl}}/a'): Promise<HistoryDraft> {
    const sendId = crypto.randomUUID();
    const sent = payload(url, { sendId });
    const request = { ...sent.request, headers: [], ...parts };

    await h.ipc.call(CHANNELS.requestSend, { ...sent, request });

    return draftOf(sendId);
}

async function draftOf(id: string): Promise<HistoryDraft> {
    const answer = (await h.ipc.call(CHANNELS.historyDraft, {
        workspaceId: 'payments',
        id,
    })) as Result<HistoryDraft>;

    // What the preload will check: an item the window could not read would open nothing.
    historyDraftResultSchema.parse(answer);

    if (!answer.ok) {
        throw new Error(JSON.stringify(answer));
    }

    return answer.value;
}

function line(key: string, value: string) {
    return { key, value, enabled: true };
}

function httpOf(item: SendableItem) {
    if (item.kind !== 'request') {
        throw new Error('not a request of HTTP');
    }

    return item;
}

/** Nothing the window receives, and nothing the history holds on disk, says the value. */
async function expectNowhere(draft: HistoryDraft, spellings: readonly string[]): Promise<void> {
    const [name = ''] = await filesOf(h);
    const stored = await readFile(join(h.root, '.mandor', 'history', 'payments', name), 'utf8');
    // The request only: a server that echoes a short value leaves it in its own answer.
    const file = JSON.stringify((JSON.parse(stored) as { request: unknown }).request);

    for (const spelling of spellings) {
        expect(JSON.stringify(draft)).not.toContain(spelling);
        expect(file).not.toContain(spelling);
    }
}

describe('opening a send again, with its secrets', () => {
    it('writes the name of the variable where a header carried the value', async () => {
        await start();

        const draft = await reopened({ headers: [line('X-Key', 'Bearer {{token}}')] });

        expect(draft.item.headers).toContainEqual(line('X-Key', 'Bearer {{token}}'));
        await expectNowhere(draft, [SECRET]);
    });

    it('writes the name where the query carried the value encoded', async () => {
        await start();

        const draft = await reopened({ query: [line('q', '{{token}}')] });

        expect(draft.item.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/a$/u);
        expect(draft.item.query).toEqual([line('q', '{{token}}')]);
        await expectNowhere(draft, [SECRET, encodeURIComponent(SECRET), 'tok+en']);
    });

    it('writes the name where the body carried the value', async () => {
        await start();

        const draft = await reopened({
            method: 'POST',
            body: { type: 'json', content: '{"key":"{{token}}"}' },
        });

        expect(httpOf(draft.item).body).toEqual({ type: 'json', content: '{"key":"{{token}}"}' });
        await expectNowhere(draft, [SECRET]);
    });

    it('turns a Basic header that held the value back into its auth', async () => {
        await start();

        const draft = await reopened({
            auth: { type: 'basic', username: 'ana', password: '{{token}}' },
        });

        expect(draft.item.auth).toEqual({
            type: 'basic',
            username: 'ana',
            password: '{{token}}',
        });
        expect(draft.item.headers.map((header) => header.key.toLowerCase())).not.toContain(
            'authorization',
        );
        await expectNowhere(draft, [SECRET, Buffer.from(`ana:${SECRET}`).toString('base64')]);
    });

    it('writes the name of a value too short to be searched for in other texts', async () => {
        await start('k9#');

        const draft = await reopened({
            method: 'POST',
            headers: [line('X-Key', '{{token}}')],
            body: { type: 'text', content: 'pin={{token}}' },
        });

        expect(draft.item.headers).toContainEqual(line('X-Key', '{{token}}'));
        expect(httpOf(draft.item).body).toEqual({ type: 'text', content: 'pin={{token}}' });
        await expectNowhere(draft, ['k9#', 'k9%23']);
    });

    it('writes the name in a body too big to stay in the entry', async () => {
        await start();

        const filler = 'x'.repeat(70_000);
        const draft = await reopened({
            method: 'POST',
            body: { type: 'text', content: `{{token}} ${filler}` },
        });

        expect(httpOf(draft.item).body).toEqual({ type: 'text', content: `{{token}} ${filler}` });
        expect(JSON.stringify(draft)).not.toContain(SECRET);
    });

    /** A history written before names were kept may hold a short value as it left. */
    it('names a value an entry holds as it left, when the window asks to open it', async () => {
        await start('k9#');

        const sendId = crypto.randomUUID();

        await h.ipc.call(CHANNELS.requestSend, payload('{{baseUrl}}/a', { sendId }));

        const [name = ''] = await filesOf(h);
        const file = join(h.root, '.mandor', 'history', 'payments', name);

        await writeFile(file, (await readFile(file, 'utf8')).replace('{{token}}', 'k9#'));

        const draft = await draftOf(sendId);

        expect(draft.item.headers).toContainEqual(line('X-Key', '{{token}}'));
    });
});

describe('opening a send again, as it was', () => {
    it('leaves out the headers a send lays down by itself and keeps the chosen ones', async () => {
        await start();

        const draft = await reopened({
            method: 'POST',
            headers: [line('Accept', 'application/xml'), line('X-Own', '1')],
            body: { type: 'json', content: '{}' },
        });

        expect(draft.item.headers.map((header) => header.key.toLowerCase())).toEqual([
            'accept',
            'x-own',
        ]);
        expect(draft.item.auth).toEqual({ type: 'none' });
    });

    it('gives a form its rows again, and leaves its files behind by name', async () => {
        await start();
        await writeFile(join(h.root, 'report.txt'), 'all of it');

        const fields = [
            { ...line('note', 'a b'), kind: 'text' as const },
            { ...line('upload', 'report.txt'), kind: 'file' as const },
        ];
        const draft = await reopened({ method: 'POST', body: { type: 'form', fields } });
        const body = httpOf(draft.item).body;

        expect(draft.files).toEqual(['report.txt']);
        expect(body).toMatchObject({
            type: 'form',
            fields: [
                { key: 'note', value: 'a b', kind: 'text' },
                { key: 'upload', value: '', kind: 'file' },
            ],
        });
        expect(draft.item.headers).toEqual([]);
    });

    it('gives an urlencoded body its rows again, a secret as its name', async () => {
        await start();

        const draft = await reopened({
            method: 'POST',
            body: { type: 'urlencoded', fields: [line('q', '{{token}}'), line('n', 'a b')] },
        });

        expect(httpOf(draft.item).body).toEqual({
            type: 'urlencoded',
            fields: [line('q', '{{token}}'), line('n', 'a b')],
        });
        await expectNowhere(draft, [SECRET, 'tok+en']);
    });

    it('leaves a body that was a file empty, and says there was one', async () => {
        await start();
        await writeFile(join(h.root, 'photo.bin'), Buffer.from([0, 255, 1, 254]));

        const draft = await reopened({
            method: 'POST',
            body: { type: 'binary', file: 'photo.bin' },
        });

        expect(httpOf(draft.item).body).toEqual({ type: 'binary', file: '' });
        expect(draft.files).toEqual(['']);
    });

    it('opens a GraphQL operation with its query and its variables', async () => {
        await start();

        const sendId = crypto.randomUUID();
        const sent = payload('{{baseUrl}}/graphql', { sendId });
        const graphql = { query: 'query Pay($id: ID) { pay(id: $id) }', variables: '{"id":"7"}' };

        await h.ipc.call(CHANNELS.requestSend, {
            ...sent,
            request: {
                ...createSendableItem({ kind: 'graphql', name: 'Pay' }),
                url: sent.request.url,
                graphql,
            },
        });

        const { item } = await draftOf(sendId);

        expect(item).toMatchObject({
            kind: 'graphql',
            graphql: { query: graphql.query, variables: '{\n    "id": "7"\n}' },
        });
    });
});
