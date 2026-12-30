import { writeFile } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseDocument } from 'yaml';

import { componentCalls } from '../../src/named-model/component-calls.js';
import { deleteComponent } from '../../src/named-model/delete-component.js';
import { renameComponent } from '../../src/named-model/rename-component.js';
import { componentRenamePlaces } from '../../src/named-model/rename-places.js';
import { callingRequests } from '../../src/named-response/calling-requests.js';
import { responseCallsIn } from '../../src/named-response/response-calls.js';
import { responseUses } from '../../src/named-response/response-uses.js';
import { entityOfPath } from '../../src/repo/entity-of-path.js';
import { nameInText } from '../../src/repo/name-in-text.js';
import { modelsWorkspace } from '../named-model/models-workspace.js';
import { CREATE, RESPONSES } from './shop-responses.js';

const SHARED = { kind: 'response' as const, name: 'NotFound' };

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

beforeEach(async () => {
    workspace = await modelsWorkspace(RESPONSES);
});

afterEach(async () => {
    await workspace.dispose();
});

describe('where a shared response is used', () => {
    it('is every request that names it among its examples', async () => {
        const uses = await responseUses(workspace.root, 'w1', 'NotFound');

        expect(uses.map(({ name, at }) => ({ name, at }))).toEqual([
            { name: 'Create order', at: ['examples/NotFound'] },
            { name: 'Get order', at: ['examples/NotFound'] },
        ]);
        await expect(responseUses(workspace.root, 'w1', 'Conflict')).resolves.toEqual([]);
        await expect(callingRequests(workspace.root, 'w1', 'Gone')).resolves.toHaveLength(1);
    });

    it('is not told of a file no id can name, which is no request of the workspace', async () => {
        const { root, at } = workspace;

        await writeFile(at('collections/shop/Copy of get.yaml'), 'examples:\n  - $ref: NotFound\n');

        const uses = await responseUses(root, 'w1', 'NotFound');

        expect(uses.map(({ name }) => name)).toEqual(['Create order', 'Get order']);
    });

    it('is asked of several at once, a request that calls two of them counted once', async () => {
        const uses = await responseUses(workspace.root, 'w1', ['NotFound', 'Gone']);

        expect(uses.map(({ name, at }) => ({ name, at }))).toEqual([
            { name: 'Create order', at: ['examples/NotFound', 'examples/Gone'] },
            { name: 'Get order', at: ['examples/NotFound'] },
        ]);
    });

    it('is read from the references and not from the other examples', () => {
        expect(responseCallsIn(parseDocument(CREATE), 'NotFound')).toHaveLength(1);
        expect(responseCallsIn(parseDocument(CREATE), 'Created')).toEqual([]);
        expect(responseCallsIn(parseDocument('name: x\n'), 'NotFound')).toEqual([]);

        const byHand = 'examples:\n  - just a text\n  - $ref: NotFound\n';

        expect(responseCallsIn(parseDocument(byHand), 'NotFound')).toHaveLength(1);
    });
});

describe('a shared response that is renamed', () => {
    it('is called by its new name by every request, in the same change', async () => {
        const { root, read } = workspace;

        await expect(renameComponent(root, 'w1', SHARED, 'Missing')).resolves.toEqual({
            renamed: 2,
            review: [],
        });
        expect(await read('collections/shop/create.yaml')).toBe(
            CREATE.replace('$ref: NotFound', '$ref: Missing'),
        );
        expect(await read('models/Missing.response.yaml')).toContain("'404'");
        expect(await read('models/models.yaml')).toContain('Missing.response.yaml');
    });

    it('tells before which files it touches', async () => {
        const places = await componentRenamePlaces(workspace.root, 'w1', SHARED, 'Missing');
        const { outcome } = await componentCalls(workspace.root, 'w1', SHARED);

        expect(outcome.renamed).toBe(2);
        expect(places.toSorted()).toEqual(
            [
                'collections/shop/create.yaml',
                'collections/shop/get.yaml',
                'models/Missing.response.yaml',
                'models/NotFound.response.yaml',
                'models/models.yaml',
            ].map((path) => `workspaces/w1/${path}`),
        );
    });

    it('does not take the name of another one', async () => {
        await expect(renameComponent(workspace.root, 'w1', SHARED, 'conflict')).rejects.toThrow(
            'conflict',
        );
    });
});

describe('a shared response that is deleted', () => {
    it('leaves the requests as they were', async () => {
        const { root, read } = workspace;

        await deleteComponent(root, 'w1', SHARED);

        expect(await read('collections/shop/create.yaml')).toBe(CREATE);
        expect(await read('models/models.yaml')).not.toContain('NotFound');
        await expect(deleteComponent(root, 'w1', SHARED)).rejects.toThrow('NotFound');
    });
});

describe('the file of a shared response, in the history', () => {
    it('is a response called like its file', () => {
        const path = 'workspaces/w1/models/errors/Conflict.response.yaml';

        expect(entityOfPath(path)).toEqual({
            area: 'response',
            workspaceId: 'w1',
            name: 'Conflict',
        });
        expect(nameInText(path, "status: '409'\n")).toBe('Conflict');
    });
});
