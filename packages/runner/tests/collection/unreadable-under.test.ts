import { join, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

import { collectionDir, type LoadWarning } from '@mandor/store-fs';

import { unreadableUnder } from '../../src/collection/unreadable-under.js';

const ROOT = join(sep, 'home', 'ana', 'Mandor', 'request', 'local');
const PLACE = { root: ROOT, workspaceId: 'payments' };

function warning(path: string, message: string, name?: string): LoadWarning {
    const file = join(collectionDir(ROOT, 'payments'), ...path.split('/'));

    return { path: `${file}.yaml`, message, ...(name === undefined ? {} : { name }) };
}

describe('the files under a target that could not be read', () => {
    it('are named by their place in the collections and the name they carry', () => {
        const warnings = [warning('orders/broken', 'bad indentation', 'Broken')];

        expect(unreadableUnder(warnings, PLACE, 'orders')).toEqual([
            { id: 'orders/broken', name: 'Broken', message: 'bad indentation' },
        ]);
    });

    it('take the last part of their place as name when they carry none', () => {
        const warnings = [warning('orders/admin/gone', 'unexpected end')];

        expect(unreadableUnder(warnings, PLACE, 'orders/admin')[0]?.name).toBe('gone');
    });

    it('never tell the disk above the collections', () => {
        const file = join(collectionDir(ROOT, 'payments'), 'orders', 'locked.yaml');
        const warnings = [warning('orders/locked', `EACCES: open '${file}'`)];

        expect(unreadableUnder(warnings, PLACE, 'orders')[0]?.message).toBe(
            `EACCES: open '${join('orders', 'locked.yaml')}'`,
        );
    });

    it('leave out those outside the target', () => {
        const warnings = [warning('orders-old/broken', 'bad'), warning('billing/broken', 'bad')];

        expect(unreadableUnder(warnings, PLACE, 'orders')).toEqual([]);
    });

    it('never count the order of the top level, even under a collection called like it', () => {
        const warnings = [warning('collections', 'unexpected end')];

        expect(unreadableUnder(warnings, PLACE, 'collections')).toEqual([]);
    });
});
