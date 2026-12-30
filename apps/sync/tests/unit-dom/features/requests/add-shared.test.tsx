// The two ways a shared response is put on requests from the tree: «New example» of one request
// and «Add example to all» of a collection or folder. Reaches `NewExampleLine`, `AddToAllLine`,
// `SharedChoices`, `SharedChoice`, `useAddToAll`, `addShared`, `takeSharedOff`, `shared-calls` and
// `folded-text`.

import { collectionStore } from '@mandor/collections';
import { failure, success } from '@mandor/ipc';
import { modelsStore } from '@mandor/models';
import {
    REQUEST_ITEM_KIND,
    type CollectionItemNode,
    type CollectionNode,
    type ModelNode,
} from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AddToAllLine } from '../../../../src/renderer/features/requests/components/examples/AddToAllLine.js';
import { NewExampleLine } from '../../../../src/renderer/features/requests/components/examples/NewExampleLine.js';
import { openRowMenu } from '../../support/row-menu.js';

const DENIED = { key: 'Denied', mark: '401', name: 'Denied', shared: true };

function item(path: string, examples?: CollectionItemNode['examples']): CollectionItemNode {
    return {
        examples,
        itemKind: REQUEST_ITEM_KIND,
        kind: 'item',
        name: path,
        path: `tienda/${path}`,
        tags: [],
    };
}

const FOLDER: CollectionNode = {
    children: [item('crear', [DENIED]), item('listar')],
    kind: 'collection',
    name: 'tienda',
    path: 'tienda',
};

function response(name: string, status: string): ModelNode {
    return { kind: 'response', name, path: name, status, title: name };
}

/** The names of the shared responses each request of the folder calls on screen. */
function called(): string[][] {
    const [collection] = collectionStore.getState().nodes;
    const items = collection?.kind === 'collection' ? collection.children : [];

    return items.map((node) =>
        node.kind === 'item' ? (node.examples ?? []).map((each) => each.name) : [],
    );
}

async function open(trigger: RegExp | string): Promise<void> {
    fireEvent.click(await screen.findByRole('menuitem', { name: trigger }));
}

function newExampleOf(node: CollectionItemNode, onEmpty: () => void = () => undefined): void {
    openRowMenu({ node, workspaceId: 'local' }, <NewExampleLine onEmpty={onEmpty} />);
}

function addToAllOf(node: CollectionNode): void {
    openRowMenu({ node, workspaceId: 'local' }, <AddToAllLine />);
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    collectionStore.getState().setNodes([FOLDER], 'local');
    modelsStore.getState().setTree([response('Denied', '401'), response('Gone', '404')]);
    // What disk holds after a write is what the window had drawn: the read says nothing new.
    vi.spyOn(window.mandor.collections, 'tree').mockImplementation(() =>
        Promise.resolve(success(collectionStore.getState().nodes)),
    );
    // Only the requests told are read back, by the collection they are in.
    vi.spyOn(window.mandor.collections, 'part').mockImplementation(() => {
        const { nodes } = collectionStore.getState();

        return Promise.resolve(success({ nodes, standing: nodes.map((node) => node.path) }));
    });
});

afterEach(() => {
    cleanup();
    collectionStore.getState().reset();
    modelsStore.getState().reset();
    shellStore.getState().reset();
});

describe('a new example where there is no shared response', () => {
    beforeEach(() => {
        modelsStore.getState().setTree([]);
    });

    it('is made at once, by a line with nothing under it', async () => {
        const onEmpty = vi.fn();

        newExampleOf(item('listar'), onEmpty);

        const line = await screen.findByRole('menuitem', { name: 'New example' });

        expect(line).not.toHaveAttribute('aria-haspopup');
        fireEvent.click(line);
        expect(onEmpty).toHaveBeenCalledOnce();
    });

    it('leaves a folder without the line that adds to all', () => {
        addToAllOf(FOLDER);

        expect(screen.queryByRole('menuitem', { name: 'Add example to all' })).toBeNull();
    });
});

describe('a new example where there are shared responses', () => {
    it('asks which: an empty one, or one of them', async () => {
        const onEmpty = vi.fn();

        newExampleOf(item('listar'), onEmpty);
        await open('New example');

        expect(await screen.findByRole('menuitem', { name: /^404\s*Gone$/u })).toBeVisible();
        fireEvent.click(screen.getByRole('menuitem', { name: 'Empty' }));
        expect(onEmpty).toHaveBeenCalledOnce();
    });

    it('does not offer again one the request already calls', async () => {
        newExampleOf(item('crear', [DENIED]));
        await open('New example');

        expect(
            await screen.findByRole('menuitem', { name: /^401\s*Denied\s*Already\s*there$/u }),
        ).toHaveAttribute('data-disabled');
    });

    it('shows the one chosen under its request before disk has taken it', async () => {
        let answer: () => void = () => undefined;
        const add = vi.spyOn(window.mandor.response, 'add').mockReturnValue(
            new Promise((resolve) => {
                answer = () => {
                    resolve(success({ had: 0, paths: [] }));
                };
            }),
        );

        newExampleOf(item('listar'));
        await open('New example');
        fireEvent.click(await screen.findByRole('menuitem', { name: /^404\s*Gone$/u }));

        await waitFor(() => {
            expect(add).toHaveBeenCalledWith({
                name: 'Gone',
                under: 'tienda/listar',
                workspaceId: 'local',
            });
        });
        expect(called()).toEqual([['Denied'], ['Gone']]);
        expect(collectionStore.getState().examplesOpen['local']).toEqual(['tienda/listar']);

        // The request keeps its turn until disk answers, and the next test writes on it.
        answer();
    });
});

describe('a shared response added to every request of a folder', () => {
    it('says on how many it is, and adds it to the rest', async () => {
        const add = vi
            .spyOn(window.mandor.response, 'add')
            .mockResolvedValue(success({ had: 1, paths: ['tienda/listar'] }));

        addToAllOf(FOLDER);
        await open('Add example to all');
        fireEvent.click(
            await screen.findByRole('menuitem', { name: /^401\s*Denied\s*In\s*1\s*of\s*2$/u }),
        );

        expect(await screen.findByText('Example added to 1 request')).toBeVisible();
        expect(add).toHaveBeenCalledWith({ name: 'Denied', under: 'tienda', workspaceId: 'local' });
        expect(called()).toEqual([['Denied'], ['Denied']]);
    });

    it('takes back from those requests only, from its notice', async () => {
        vi.spyOn(window.mandor.response, 'add').mockResolvedValue(
            success({ had: 1, paths: ['tienda/listar'] }),
        );

        const remove = vi.spyOn(window.mandor.response, 'remove').mockResolvedValue(success({}));

        addToAllOf(FOLDER);
        await open('Add example to all');
        fireEvent.click(
            await screen.findByRole('menuitem', { name: /^401\s*Denied\s*In\s*1\s*of\s*2$/u }),
        );
        fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));

        await waitFor(() => {
            expect(remove).toHaveBeenCalledWith({
                name: 'Denied',
                paths: ['tienda/listar'],
                workspaceId: 'local',
            });
        });
        expect(called()).toEqual([['Denied'], []]);
    });

    it('undoes on screen what disk refused, and says so', async () => {
        const read = collectionStore.getState().nodes;

        vi.spyOn(window.mandor.response, 'add').mockResolvedValue(failure('fs-write', 'no'));
        vi.spyOn(window.mandor.collections, 'tree').mockResolvedValue(success(read));
        addToAllOf(FOLDER);
        await open('Add example to all');
        fireEvent.click(await screen.findByRole('menuitem', { name: /^404\s*Gone$/u }));

        expect(await screen.findByRole('status')).toBeVisible();
        expect(called()).toEqual([['Denied'], []]);
    });

    it('narrows a long list as one types', async () => {
        const many = Array.from({ length: 11 }, (_, at) => response(`Denied${String(at)}`, '401'));

        modelsStore.getState().setTree([...many, response('Inválido', '422')]);
        addToAllOf(FOLDER);
        await open('Add example to all');

        const field = await screen.findByRole('searchbox', { name: 'Filter responses' });

        field.textContent = 'invalido';
        fireEvent.input(field);

        expect(await screen.findByRole('menuitem', { name: /^422\s*Inválido$/u })).toBeVisible();
        expect(screen.queryByRole('menuitem', { name: /^401\s*Denied1$/u })).toBeNull();
    });
});
