// A batch cut short and sent again finds whole what it had made: a node is written once, with all
// it was asked to say, and only then listed in the order of its level.
import { basename } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

/** The file whose write the next call dies before; empty, nothing is cut. */
const cut = vi.hoisted(() => ({ before: '' }));

vi.mock('../../../../../packages/store-fs/src/disk/atomic-write.js', async (importOriginal) => {
    const real = await importOriginal<Record<string, unknown>>();
    const write = real['atomicWrite'] as (path: string, contents: string) => Promise<void>;

    return {
        ...real,
        atomicWrite(path: string, contents: string) {
            return basename(path) === cut.before
                ? Promise.reject(new Error('the process was cut'))
                : write(path, contents);
        },
    };
});

const MADE = z.object({ id: z.string(), sameNameAs: z.array(z.string()).optional() });

let appData: string;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    appData = (await committed()).appData;
    session = await startMcpSession(appData);
});

afterEach(async () => {
    cut.before = '';
    await session.close();
});

/** Dies before the write of `file`, then sends the same call again from a new process. */
async function cutAndSentAgain(file: string, tool: string, input: Record<string, unknown>) {
    cut.before = file;
    await session.refusal(tool, input);
    cut.before = '';
    await session.close();
    session = await startMcpSession(appData);

    return session.json(tool, input, MADE);
}

function read(tool: string, input: Record<string, unknown>) {
    return session.json(tool, input, z.record(z.string(), z.unknown()));
}

describe('a create cut before the order of its level was written', () => {
    it('left the request whole, so the one sent again is told of it', async () => {
        const input = {
            parent: 'payments/orders',
            name: 'Cut',
            method: 'DELETE',
            url: '{{baseUrl}}/a',
        };
        const again = await cutAndSentAgain('collection.yaml', 'create_request', input);
        const [left] = again.sameNameAs ?? [];

        expect(again.sameNameAs).toHaveLength(1);
        expect(await read('get_item', { id: left })).toMatchObject({
            item: { url: '{{baseUrl}}/a' },
        });
    });

    it.each([
        ['collection', 'create_collection', { workspace: 'payments' }, 'collections.yaml'],
        ['folder', 'create_folder', { parent: 'payments/orders' }, 'collection.yaml'],
    ])('left the %s with everything it says', async (_, tool, where, order) => {
        const input = { ...where, name: 'Cut', description: 'Said from the start.' };
        const again = await cutAndSentAgain(order, tool, input);
        const [left] = again.sameNameAs ?? [];

        expect(again.sameNameAs).toHaveLength(1);
        expect(await read('get_folder', { id: left })).toMatchObject({
            folder: { description: 'Said from the start.' },
        });
    });

    it('leaves no folder behind when cut before its own file was written', async () => {
        const list = async () => (await session.call('list_items', { workspace: 'payments' })).text;
        const before = await list();

        cut.before = 'folder.yaml';
        await session.refusal('create_folder', { parent: 'payments/orders', name: 'Cut' });

        expect(await list()).toBe(before);
    });

    it('left the doc with its text', async () => {
        const input = { workspace: 'payments', title: 'Cut', text: 'Its body.' };

        const again = await cutAndSentAgain('docs.yaml', 'create_doc', input);

        expect(again.sameNameAs).toHaveLength(1);

        const listed = await session.call('list_docs', { workspace: 'payments' });
        const names = [...listed.text.matchAll(/"name":"([^"]+\.md)"/gu)].map(([, name]) => name);
        const texts = await Promise.all(
            names.map((name) => read('get_doc', { workspace: 'payments', name })),
        );

        expect(texts.map(({ text }) => text)).toEqual([
            '---\ntitle: Cut\n---\nIts body.',
            '---\ntitle: Cut\n---\nIts body.',
        ]);
    });
});
