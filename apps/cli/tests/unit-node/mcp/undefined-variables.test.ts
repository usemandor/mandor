// A request that names what nothing defines is sent and saved as it came: the answer says which
// names, never a value, and only when there is something to say.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { runMandor } from '../../../src/cli/run-mandor.js';
import { type CliFixture, seedOrders } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';
import { testIo } from '../support/test-io.js';

const NAMES = z.array(z.string()).optional();

const TOLD = { undefinedVariables: NAMES, secretsWithheld: NAMES };

const SENT = z.object(TOLD);

const RUN = z.object({
    secretsWithheld: NAMES,
    requests: z.array(z.object({ ...TOLD, id: z.string() })),
});

const WRITTEN = z.object({ id: z.string(), hash: z.string(), undefinedVariables: NAMES });

const WORKSPACES = z.object({ workspaces: z.array(z.object({ hash: z.string() })) });

/** A query, a header and a `:name` nothing fills. */
const LOOSE = {
    url: '{{baseUrl}}/users/:id?org={{org}}',
    headers: [{ enabled: true, key: 'X-Trace', value: '{{trace}}' }],
};

let fixture: CliFixture;
let session: McpSession;

const committed = committedFixtures('request', seedOrders);

beforeEach(async () => {
    fixture = await committed();
    session = await startMcpSession(fixture.appData, {
        allow: { execute: true, scripts: false, secretsEnv: false },
    });
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

describe('what a send says of the names nothing gave a value', () => {
    it('names them and sends the request as written', async () => {
        await fixture.request('orders/list', { name: 'List', ...LOOSE });

        const answer = await session.json('send_request', { id: 'payments/orders/list' }, SENT);

        expect(answer).toEqual({ undefinedVariables: ['org', 'trace', ':id'] });
        expect(fixture.received).toHaveLength(1);
    });

    it('names a secret with no value among the secrets, not among the variables', async () => {
        const headers = [{ enabled: true, key: 'Authorization', value: 'Bearer {{token}}' }];

        await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/a', headers });

        const answer = await session.json('send_request', { id: 'payments/orders/list' }, SENT);

        expect(answer).toEqual({ secretsWithheld: ['token'] });
    });

    it('says nothing of a request whose names all have a value', async () => {
        await expect(
            session.json('send_request', { id: 'payments/orders/list' }, SENT),
        ).resolves.toEqual({});
    });

    it('names them on the request of a run that has them', async () => {
        await fixture.request('orders/list', { name: 'List', ...LOOSE });

        const run = await session.json('run_collection', { id: 'payments/orders' }, RUN);

        expect(run.requests.map((each) => each.undefinedVariables)).toEqual([
            undefined,
            ['org', 'trace', ':id'],
        ]);
    });

    it('tells them under the request in a terminal', async () => {
        await fixture.request('orders/list', { name: 'List', ...LOOSE });

        const argv = ['run', 'Payments/Orders/List'];
        const { io, out } = testIo(argv, { appData: fixture.appData });

        await runMandor(io);

        expect(out.text()).toContain('undefined variables: org, trace, :id');
    });
});

describe('what a write says of the names nothing defines', () => {
    it('names them on a create and an edit, and saves the request all the same', async () => {
        const made = await session.json(
            'create_request',
            { parent: 'payments/orders', name: 'Loose', ...LOOSE },
            WRITTEN,
        );

        expect(made.undefinedVariables).toEqual(['org', 'trace', ':id']);

        const edited = await session.json(
            'update_request',
            { id: made.id, expectedHash: made.hash, url: '{{baseUrl}}/users', headers: [] },
            WRITTEN,
        );

        expect(edited.undefinedVariables).toBeUndefined();
    });

    it('names none a before-send script of the request or its folders writes by name', async () => {
        await fixture.file(
            'orders/collection.yaml',
            'name: Orders\norder: [create, list]\nscripts:\n  onBeforeRequest:\n    source: mandor.variables.set("org", "a")\n',
        );

        const made = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Signed',
                url: '{{baseUrl}}/a?org={{org}}&at={{at}}&who={{who}}',
                scripts: {
                    onBeforeRequest: { source: "mandor.variables.set('at', '1')" },
                    onResponse: { source: "mandor.variables.set('who', '1')" },
                },
            },
            WRITTEN,
        );

        expect(made.undefinedVariables).toEqual(['who']);
    });

    it('names what the auth of a request calls and nothing defines', async () => {
        const made = await session.json(
            'create_request',
            {
                parent: 'payments/orders',
                name: 'Signed',
                url: '{{baseUrl}}/a',
                auth: { type: 'bearer', token: '{{nobody}}' },
            },
            WRITTEN,
        );

        expect(made.undefinedVariables).toEqual(['nobody']);
    });

    it('names what the auth and headers of a collection or folder call, on create and edit', async () => {
        const headers = [{ enabled: true, key: 'X-Trace', value: '{{trace}} {{own}}' }];
        const variables = [{ name: 'own', value: '1' }];
        const auth = { type: 'bearer', token: '{{nobody}}' };
        const collection = await session.json(
            'create_collection',
            { workspace: 'payments', name: 'Signed', auth, headers, variables },
            WRITTEN,
        );
        const folder = await session.json(
            'create_folder',
            { parent: collection.id, name: 'Old', headers },
            WRITTEN,
        );

        expect(collection.undefinedVariables).toEqual(['nobody', 'trace']);
        expect(folder.undefinedVariables).toEqual(['trace']);

        const edited = await session.json(
            'update_folder',
            { id: folder.id, expectedHash: folder.hash, headers: [] },
            WRITTEN,
        );

        expect(edited.undefinedVariables).toBeUndefined();
    });

    it('names what the auth of the workspace calls', async () => {
        const { workspaces } = await session.json('list_workspaces', {}, WORKSPACES);
        const auth = { type: 'bearer', token: '{{nobody}}' };
        const written = await session.json(
            'update_workspace',
            { workspace: 'payments', expectedHash: workspaces[0]?.hash, auth },
            WRITTEN,
        );

        expect(written.undefinedVariables).toEqual(['nobody']);
    });

    it('says in the description of the tools that a script may still give them a value', async () => {
        const { tools } = await session.client.listTools();
        const told = tools.filter(({ name }) =>
            ['create_request', 'update_request'].includes(name),
        );

        expect(told.map(({ description }) => description)).toEqual([
            expect.stringContaining('a script may still give'),
            expect.stringContaining('a script may still give'),
        ]);
    });
});
