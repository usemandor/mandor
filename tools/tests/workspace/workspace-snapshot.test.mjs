import { describe, expect, it } from 'vitest';

import { snapshotOf, workspaceFiles } from '../../workspace/workspace-snapshot.mjs';

/** One workspace as the app lays it out, its ids passed in so two copies can differ in them. */
function workspace({ workspaceId, collection, folder, item, environment, source }) {
    return {
        'workspace.yaml': `id: ${workspaceId}\nkind: sync\nname: Tienda\ndefaultEnvironment: ${environment}\n`,
        [`environments/${environment}.yaml`]: 'name: Producción\nvariables: []\n',
        'collections/collections.yaml': `order:\n  - ${collection}\n`,
        [`collections/${collection}/collection.yaml`]: 'name: Tienda\n',
        [`collections/${collection}/${folder}/folder.yaml`]: 'name: Cuerpos\n',
        [`collections/${collection}/${folder}/${item}.yaml`]: `name: listar\norigin:\n  kind: mandor\n  sourceId: ${source}\n  fingerprint: abc\n`,
        'docs/d1.md': '---\ntitle: Léeme\n---\n# Tienda\n',
    };
}

const FIRST = {
    workspaceId: 'w1',
    collection: 'c1',
    folder: 'f1',
    item: 'i1',
    environment: 'e1',
    source: 'doc-1',
};

const SECOND = {
    workspaceId: 'w2',
    collection: 'c2',
    folder: 'f2',
    item: 'i2',
    environment: 'e2',
    source: 'doc-2',
};

describe('a workspace read by what a person would call things (snapshotOf)', () => {
    it('gives the same snapshot to two copies that differ only in their ids', () => {
        expect(snapshotOf(workspace(SECOND))).toEqual(snapshotOf(workspace(FIRST)));
    });

    it('names every path by the visible names, and a reference to another file by the name it points at', () => {
        const snapshot = snapshotOf(workspace(FIRST));

        expect(Object.keys(snapshot).toSorted()).toEqual([
            'collections/Tienda/Cuerpos/folder.yaml',
            'collections/Tienda/Cuerpos/listar.yaml',
            'collections/Tienda/collection.yaml',
            'collections/collections.yaml',
            'docs/Léeme.md',
            'environments/Producción.yaml',
            'workspace.yaml',
        ]);
        expect(snapshot['collections/collections.yaml']).toContain('<collections/Tienda>');
        expect(snapshot['workspace.yaml']).toContain('<environments/Producción>');
    });

    it('reads the folders of docs by name, and their order file as part of the whole', () => {
        const filed = (folder) =>
            snapshotOf({
                'docs/docs.yaml': `order:\n  - ${folder}\n`,
                [`docs/${folder}/folder.yaml`]: 'name: Guías\n',
                [`docs/${folder}/guia.md`]: 'Read the docs first.\n',
            });

        expect(filed('f2')).toEqual(filed('f1'));
        expect(filed('f1')['docs/docs.yaml']).toContain('<docs/Guías>');
        expect(filed('f1')['docs/Guías/guia.md']).toBe('Read the docs first.\n');
    });

    it('leaves out what every import writes anew: the document an item came from and its hash', () => {
        const snapshot = snapshotOf(workspace(FIRST));

        expect(snapshot['collections/Tienda/Cuerpos/listar.yaml']).toContain(
            '"sourceId": "<source>"',
        );
        expect(snapshot['collections/Tienda/Cuerpos/listar.yaml']).toContain(
            '"fingerprint": "<fingerprint>"',
        );
    });

    it('leaves out the id and the name of the workspace, and nothing else of its file', () => {
        const snapshot = snapshotOf(workspace(FIRST));

        expect(snapshot['workspace.yaml']).toContain('"name": "<workspace>"');
        expect(snapshot['workspace.yaml']).toContain('"id": "<workspace>"');
        expect(snapshot['workspace.yaml']).toContain('"kind": "sync"');
    });

    it('tells apart two copies that differ in what a file says', () => {
        const changed = {
            ...workspace(SECOND),
            'environments/e2.yaml': 'name: Producción\nvariables:\n  - name: a\n',
        };

        expect(snapshotOf(changed)).not.toEqual(snapshotOf(workspace(FIRST)));
    });

    it('tells apart two copies that differ in a file one of them has no more', () => {
        const fewer = Object.fromEntries(
            Object.entries(workspace(SECOND)).filter(([path]) => path !== 'docs/d1.md'),
        );

        expect(snapshotOf(fewer)).not.toEqual(snapshotOf(workspace(FIRST)));
    });

    it('keeps a doc, a schema and its text apart from the yaml, by text', () => {
        const files = {
            'graphql-schemas/g1.yaml': 'name: Tienda\n',
            'graphql-schemas/g1.graphql': 'type Query { a: Int }\n',
            'docs/guia.md': '# Sin título\n',
        };

        expect(snapshotOf(files)).toEqual({
            'docs/guia.md': '# Sin título\n',
            'graphql-schemas/Tienda.graphql': 'type Query { a: Int }\n',
            'graphql-schemas/Tienda.yaml': JSON.stringify({ name: 'Tienda' }, null, 2),
        });
    });

    it('refuses to pair two things that go by the same name: it could not tell which is which', () => {
        const files = {
            'environments/e1.yaml': 'name: Igual\n',
            'environments/e2.yaml': 'name: Igual\n',
        };

        expect(() => snapshotOf(files)).toThrow('two things go by environments/Igual');
    });

    it('keeps a file that is not YAML as it is', () => {
        expect(snapshotOf({ 'environments/e1.yaml': ': : :\n  - [' })).toEqual({
            'environments/e1.yaml': ': : :\n  - [',
        });
    });
});

describe('the files of one workspace of a tree (workspaceFiles)', () => {
    it('reads each file below the folder, by path from it, and no other workspace', async () => {
        const tree = {
            list: () =>
                Promise.resolve([
                    'workspaces/w1/workspace.yaml',
                    'workspaces/w1/docs/d1.md',
                    'workspaces/w10/workspace.yaml',
                ]),
            read: (path) => Promise.resolve(`text of ${path}`),
        };

        expect(await workspaceFiles(tree, 'workspaces/w1')).toEqual({
            'workspace.yaml': 'text of workspaces/w1/workspace.yaml',
            'docs/d1.md': 'text of workspaces/w1/docs/d1.md',
        });
    });
});
