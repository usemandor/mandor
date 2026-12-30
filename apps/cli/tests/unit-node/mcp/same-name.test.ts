// A batch cut short and sent again makes its nodes twice: they are saved, and the answer says
// which ones already had the name.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const MADE = z.object({
    id: z.string(),
    hash: z.string().optional(),
    sameNameAs: z.array(z.string()).optional(),
});

let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    const fixture = await committed();

    session = await startMcpSession(fixture.appData);
});

afterEach(async () => {
    await session.close();
});

function make(tool: string, input: Record<string, unknown>) {
    return session.json(tool, input, MADE);
}

function request(name: string, method: string) {
    return make('create_request', {
        parent: 'payments/orders',
        name,
        method,
        url: '{{baseUrl}}/a',
    });
}

describe('what a create says of the names already taken in the same place', () => {
    it('names the requests of the same name and method, and no other', async () => {
        const first = await request('Twin', 'GET');
        const other = await request('Twin', 'DELETE');
        const second = await request('Twin', 'GET');
        const third = await request('Twin', 'GET');

        expect(first.sameNameAs).toBeUndefined();
        expect(other.sameNameAs).toBeUndefined();
        expect(second.sameNameAs).toEqual([first.id]);
        expect(third.sameNameAs).toEqual([first.id, second.id]);
    });

    it('reads again a folder something else wrote in', async () => {
        const first = await request('Twin', 'GET');

        await make('update_request', { id: first.id, expectedHash: first.hash, name: 'Renamed' });

        expect((await request('Twin', 'GET')).sameNameAs).toBeUndefined();
        expect((await request('Renamed', 'GET')).sameNameAs).toEqual([first.id]);
    });

    it('names the collections and folders of the same name beside it', async () => {
        const collection = await make('create_collection', { workspace: 'payments', name: 'Two' });
        const again = await make('create_collection', { workspace: 'payments', name: 'Two' });
        const folder = await make('create_folder', { parent: collection.id, name: 'Two' });
        const twin = await make('create_folder', { parent: collection.id, name: 'Two' });

        expect(again.sameNameAs).toEqual([collection.id]);
        expect(folder.sameNameAs).toBeUndefined();
        expect(twin.sameNameAs).toEqual([folder.id]);
    });

    it('names the environments of the workspace and the workspaces of the origin', async () => {
        const staging = { workspace: 'payments', name: 'Twin' };
        const first = await make('create_environment', staging);
        const second = await make('create_environment', staging);
        const shop = { origin: 'Local', app: 'request', name: 'Twin' };
        const one = await make('create_workspace', shop);
        const other = await make('create_workspace', shop);

        expect(first.sameNameAs).toBeUndefined();
        expect(second.sameNameAs).toEqual([first.id]);
        expect(one.sameNameAs).toBeUndefined();
        expect(other.sameNameAs).toEqual([one.id]);
    });

    it('names the docs of the same title in the same folder, and no other', async () => {
        const doc = { workspace: 'payments', title: 'Twin', text: 'Body.' };
        const first = await make('create_doc', doc);
        const folder = await make('create_folder', { parent: 'payments/_docs', name: 'Guides' });
        const inside = await make('create_doc', { ...doc, folder: folder.id });
        const second = await make('create_doc', doc);

        expect(first.sameNameAs).toBeUndefined();
        expect(inside.sameNameAs).toBeUndefined();
        expect(second.sameNameAs).toEqual([first.id]);
    });

    it('names the folders of docs of the same name beside it', async () => {
        const first = await make('create_folder', { parent: 'payments/_docs', name: 'Guides' });
        const second = await make('create_folder', { parent: 'payments/_docs', name: 'Guides' });

        expect(first.sameNameAs).toBeUndefined();
        expect(second.sameNameAs).toEqual([first.id]);
    });
});
