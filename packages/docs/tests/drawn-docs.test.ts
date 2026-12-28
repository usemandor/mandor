// Reaches `drawn-docs`, `doc-changes` and `fold-workspace-docs`.

import { shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { docsStore } from '../src/docs-store.js';
import { applyDocChange } from '../src/lib/doc-changes.js';
import { drawnDocs } from '../src/lib/drawn-docs.js';
import { foldWorkspaceDocs } from '../src/lib/fold-workspace-docs.js';

import { docNode, folderNode } from './support/doc-tree.js';

const ALPHA = docNode('a.md', 'Alpha');
const ZULU = docNode('z.md', 'Zulu');
const MIKE = docNode('m.md', 'Mike');

function paths(nodes: { path: string }[]): string[] {
    return nodes.map((node) => node.path);
}

beforeEach(() => {
    docsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.setState({ activeWorkspaceId: 'events' });
});

afterEach(() => {
    shellStore.getState().reset();
});

describe('a change painted on the tree of docs', () => {
    it('keeps a level nobody ordered by title when a doc arrives', () => {
        const nodes = applyDocChange([ALPHA, ZULU], { kind: 'add', parent: '', node: MIKE });

        expect(paths(nodes)).toEqual(['a.md', 'm.md', 'z.md']);
    });

    it('leaves a level ordered by hand as it is, with the new one last', () => {
        const nodes = applyDocChange([ZULU, ALPHA], { kind: 'add', parent: '', node: MIKE });

        expect(paths(nodes)).toEqual(['z.md', 'a.md', 'm.md']);
    });

    it('keeps the level of a folder by title when a line of it is renamed', () => {
        const folder = folderNode('guides', 'Guides', [
            docNode('a.md', 'Alpha', 'guides'),
            docNode('m.md', 'Mike', 'guides'),
        ]);
        const [changed] = applyDocChange([folder], {
            kind: 'rename',
            path: 'guides/a.md',
            name: 'Zulu',
        });

        expect(changed?.kind === 'folder' ? paths(changed.children) : []).toEqual([
            'guides/m.md',
            'guides/a.md',
        ]);
    });

    it('draws only what waits for the workspace on screen, with its docs', () => {
        const { docs } = drawnDocs(
            [ALPHA],
            [
                { workspaceId: 'events', change: { kind: 'add', parent: '', node: ZULU } },
                { workspaceId: 'other', change: { kind: 'add', parent: '', node: MIKE } },
            ],
        );

        expect(docs.map((doc) => doc.name)).toEqual(['a.md', 'z.md']);
    });
});

describe('folding the docs of the workspace', () => {
    it('closes every folder, the ones inside the others too', () => {
        docsStore
            .getState()
            .setTree([folderNode('a', 'A', [folderNode('a/b', 'B')]), docNode('x.md', 'X')]);

        foldWorkspaceDocs();

        expect(docsStore.getState().folded).toEqual({ events: ['a', 'a/b'] });
    });
});
