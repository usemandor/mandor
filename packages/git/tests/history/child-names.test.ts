import { describe, expect, it } from 'vitest';

import { childNames } from '../../src/history/child-names.js';
import { COL, origins, saved, WS } from '../support/origin.js';

const origin = origins();

const ORDERS = `${COL}/collection.yaml`;
const COLLECTIONS = `${WS}/collections/collections.yaml`;
const DOCS = `${WS}/docs/docs.yaml`;

describe('the name of each child a folder orders (child-names)', () => {
    it('names items, folders and collections by what their order calls them', async () => {
        const { root } = await origin();

        await saved(root, {
            [`${COL}/admin/folder.yaml`]: 'name: Administración\norder: []\n',
            [`${COL}/bare.yaml`]: 'url: https://api.test\n',
        });

        await expect(childNames(root, 'HEAD', ORDERS)).resolves.toEqual(
            new Map([
                ['create', 'Crear pedido'],
                ['show', 'Ver pedido'],
                ['admin', 'Administración'],
                ['collection', 'Pedidos'],
            ]),
        );
        await expect(childNames(root, 'HEAD', COLLECTIONS)).resolves.toEqual(
            new Map([['orders', 'Pedidos']]),
        );
    });

    it('reads a name written over several lines, of an item and of a note', async () => {
        const { root } = await origin();

        await saved(root, {
            [`${COL}/long.yaml`]: 'name: >-\n  Crear un pedido\n  con todo\nurl: /a\n',
            [`${WS}/docs/long.md`]: '---\ntitle: >-\n  Una guía\n  larga\n---\n\ntitle: no\n',
            [`${WS}/docs/plain.md`]: 'Sin título\n',
        });
        const items = await childNames(root, 'HEAD', ORDERS);
        const notes = await childNames(root, 'HEAD', DOCS);

        expect(items.get('long')).toBe('Crear un pedido con todo');
        expect(notes).toEqual(
            new Map([
                ['guide.md', 'Guía de inicio'],
                ['long.md', 'Una guía larga'],
            ]),
        );
    });

    it('reads a name its file ends with', async () => {
        const { root } = await origin();

        await saved(root, { [`${COL}/last.yaml`]: 'url: /a\nname: Al final\n' });

        expect((await childNames(root, 'HEAD', ORDERS)).get('last')).toBe('Al final');
    });

    it('leaves out a child that says its name under the field of the other kind', async () => {
        const { root } = await origin();

        await saved(root, {
            [`${COL}/titled.yaml`]: 'title: Solo título\n',
            [`${WS}/docs/named.md`]: '---\nname: Solo nombre\n---\n',
        });

        expect((await childNames(root, 'HEAD', ORDERS)).has('titled')).toBe(false);
        expect((await childNames(root, 'HEAD', DOCS)).has('named.md')).toBe(false);
    });

    it('answers none for a revision the history does not have', async () => {
        const { root } = await origin();

        await expect(childNames(root, 'gone^', ORDERS)).resolves.toEqual(new Map());
    });
});
