// The direction of a saved message through the contract: `export_document` writes it as the
// `action` of its operation, and `import_document` reads it back as it was.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const ID = z.object({ id: z.string() });

const DOCUMENT = z.object({
    operations: z.record(z.string(), z.object({ action: z.string(), 'x-mandor-name': z.string() })),
});

type Node = {
    name: string;
    itemKind?: string | undefined;
    direction?: string | undefined;
    children?: Node[] | undefined;
};

const NODE: z.ZodType<Node> = z.lazy(() =>
    z.object({
        name: z.string(),
        itemKind: z.string().optional(),
        direction: z.string().optional(),
        children: z.array(NODE).optional(),
    }),
);

const LISTED = z.object({
    origins: z.array(z.object({ workspaces: z.array(z.object({ collections: z.array(NODE) })) })),
});

/** What is sent to the server and what it sends back, over both transports. */
const MESSAGES = [
    ['create_message', 'join', undefined],
    ['create_message', 'welcome', 'incoming'],
    ['create_socketio_message', 'order:subscribe', 'outgoing'],
    ['create_socketio_message', 'order.updated', 'incoming'],
] as const;

const DIRECTIONS = {
    join: undefined,
    welcome: 'incoming',
    'order:subscribe': undefined,
    'order.updated': 'incoming',
};

let fixture: CliFixture;
let session: McpSession;
let path: string;

beforeEach(async () => {
    fixture = await startCliFixture();
    session = await startMcpSession(fixture.appData);
    path = join(dirname(fixture.root), 'asyncapi.json');
    await initRepo(fixture.root);
    await initRepo(fixture.realtimeRoot);

    const { id } = await session.json('create_collection', { workspace: 'Chat', name: 'E' }, ID);

    for (const [tool, name, direction] of MESSAGES) {
        await session.json(tool, { parent: id, name, direction }, ID);
    }
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

/** The direction of each item of a workspace, by its name. */
async function directionsOf(workspace: string): Promise<Record<string, string | undefined>> {
    const { origins } = await session.json('list_items', { workspace }, LISTED);
    const found: [string, string | undefined][] = [];
    const pending = origins.flatMap(({ workspaces }) =>
        workspaces.flatMap(({ collections }) => collections),
    );

    for (const node of pending) {
        pending.push(...(node.children ?? []));

        if (node.itemKind !== undefined) {
            found.push([node.name, node.direction]);
        }
    }

    return Object.fromEntries(found);
}

describe('the direction of a message in the contract', () => {
    it('is the action of its operation, and comes back from the document', async () => {
        await session.json(
            'export_document',
            { workspace: 'Chat', format: 'asyncapi', path },
            z.object({ written: z.array(z.string()) }),
        );

        const { operations } = DOCUMENT.parse(JSON.parse(await readFile(path, 'utf8')));
        const actions = Object.values(operations).map((each) => [
            each['x-mandor-name'],
            each.action,
        ]);

        expect(Object.fromEntries(actions)).toEqual({
            join: 'receive',
            welcome: 'send',
            'order:subscribe': 'receive',
            'order.updated': 'send',
        });

        await session.json(
            'create_workspace',
            { origin: 'Local', app: 'realtime', name: 'Copy' },
            ID,
        );
        await session.json('import_document', { paths: [path], workspace: 'Copy' }, z.object({}));

        expect(await directionsOf('Copy')).toStrictEqual(DIRECTIONS);
        expect(await directionsOf('Chat')).toStrictEqual(DIRECTIONS);
    });
});
