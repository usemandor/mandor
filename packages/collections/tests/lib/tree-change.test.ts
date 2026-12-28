import type { CollectionNode } from '@mandor/schema';
import { buildsOn, changedPaths } from '@mandor/shell';
import { describe, expect, it } from 'vitest';

import { siblingNames } from '../../src/lib/sibling-names.js';
import { applyTreeChange } from '../../src/lib/tree-change.js';
import { TWO_FOLDERS } from '../support/two-folders.js';

const FOLDER: CollectionNode = { kind: 'folder', name: 'Altas', path: 'pedidos/a1', children: [] };
const ADD = { kind: 'add', parent: 'pedidos', node: FOLDER } as const;

describe('one change applied to the tree (applyTreeChange)', () => {
    it('adds a node at the end of its folder, and only once', () => {
        const once = applyTreeChange(TWO_FOLDERS, ADD);

        expect(siblingNames(once, 'pedidos')).toEqual(['Pedido creado', 'Pedido pagado', 'Altas']);
        expect(applyTreeChange(once, ADD)).toBe(once);
    });

    it('leaves every branch it does not touch as it was', () => {
        const next = applyTreeChange(TWO_FOLDERS, ADD);

        expect(next[1]).toBe(TWO_FOLDERS[1]);
        expect(next[0]).not.toBe(TWO_FOLDERS[0]);
    });

    it('takes what a moved folder holds along with it', () => {
        const next = applyTreeChange(TWO_FOLDERS, {
            kind: 'place',
            from: 'envios',
            to: 'pedidos/envios',
            parent: 'pedidos',
            before: null,
        });

        expect(siblingNames(next, 'pedidos/envios')).toEqual(['Envio creado', 'Envio anulado']);
        expect(next).toHaveLength(1);
    });

    it('changes nothing for a path or a folder the tree no longer holds', () => {
        const rename = { kind: 'rename', path: 'nada', name: 'Algo' } as const;
        const place = {
            kind: 'place',
            from: 'envios',
            to: 'nada/envios',
            parent: 'nada',
            before: null,
        } as const;

        expect(applyTreeChange(TWO_FOLDERS, rename)).toBe(TWO_FOLDERS);
        expect(applyTreeChange(TWO_FOLDERS, { kind: 'remove', path: 'nada' })).toBe(TWO_FOLDERS);
        expect(applyTreeChange(TWO_FOLDERS, place)).toBe(TWO_FOLDERS);
    });

    it('tells which changes stand on a node another one was to make', () => {
        const inside = { kind: 'rename', path: 'pedidos/a1/uno', name: 'Uno' } as const;

        expect(buildsOn(inside, ADD)).toBe(true);
        expect(buildsOn({ kind: 'remove', path: 'pedidos/a10' }, ADD)).toBe(false);
        expect(buildsOn(ADD, inside)).toBe(false);
        expect(changedPaths(ADD)).toEqual(['pedidos/a1']);
    });
});
