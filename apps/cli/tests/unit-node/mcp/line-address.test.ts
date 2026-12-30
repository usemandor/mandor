/** The docs and models written by their address, as collections are: `line-id`. */
import { initRepo } from '@mandor/git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, seedOrders, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

const MADE = z.looseObject({ id: z.string() });
const CREATED = z.looseObject({ created: z.array(MADE) });
const MOVED = z.looseObject({ id: z.string() });
const DELETED = z.looseObject({ deleted: z.string() });

let fixture: CliFixture;
let session: McpSession;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedOrders(fixture);
    session = await startMcpSession(fixture.appData);
    await initRepo(fixture.root);
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

async function folderAt(parent: string, name: string): Promise<string> {
    return (await session.json('create_folder', { parent, name }, MADE)).id;
}

describe('a doc, a model or a folder of either written by its address', () => {
    it('takes folders of models where an id goes, to create, move and delete', async () => {
        const errors = await folderAt(`${WORKSPACE}/_models`, 'Errores');
        const http = await folderAt('Payments/_models/Errores', 'Http');
        const models = [{ name: 'NotFound', schema: '{"type":"object"}' }];
        const folder = 'Payments/_models/Errores/Http';
        const made = await session.json(
            'create_models',
            { workspace: WORKSPACE, folder, models },
            CREATED,
        );

        expect(http.startsWith(`${errors}/`)).toBe(true);
        expect(made.created[0]?.id).toBe(`${http}/NotFound.model.yaml`);

        const moved = await session.json(
            'move_node',
            { id: `${folder}/NotFound`, parent: 'Payments/_models' },
            MOVED,
        );

        expect(moved.id).toBe(`${WORKSPACE}/_models/NotFound.model.yaml`);
        await expect(session.json('delete_folder', { id: folder }, DELETED)).resolves.toMatchObject(
            {
                deleted: http,
            },
        );
    });

    it('takes folders of docs the same way', async () => {
        const guides = await folderAt(`${WORKSPACE}/_docs`, 'Guides');
        const doc = await session.json(
            'create_doc',
            { workspace: WORKSPACE, title: 'Start', text: 'Hi', folder: 'Payments/_docs/Guides' },
            MADE,
        );

        expect(doc.id.startsWith(`${guides}/`)).toBe(true);

        const moved = await session.json(
            'move_node',
            { id: ['Payments/_docs/Guides/Start'], parent: 'Payments/_docs' },
            z.looseObject({ moved: z.array(MOVED) }),
        );

        expect(moved.moved[0]?.id).toMatch(/^payments\/_docs\/[^/]+$/);
        await expect(
            session.json('delete_folder', { id: 'Payments/_docs/Guides' }, DELETED),
        ).resolves.toMatchObject({ deleted: guides });
    });
});
