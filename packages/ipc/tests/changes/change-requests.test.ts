import { describe, expect, it } from 'vitest';

import { changeReadRequestSchema } from '../../src/changes/change-read.js';
import { changeIdSchema } from '../../src/changes/change-id.js';
import { changeDiffRequestSchema } from '../../src/changes/change-diff.js';
import { changeTitleSchema } from '../../src/changes/change-title.js';
import {
    changesRestoreRequestSchema,
    changeUndoRequestSchema,
} from '../../src/changes/change-undo.js';
import { changesListRequestSchema } from '../../src/changes/changes-list.js';
import { changesPendingRequestSchema } from '../../src/changes/changes-pending.js';
import { createFakeBridge } from '../../src/testing/fake-bridge.js';

const ID = 'a'.repeat(40);

function restoring(thing: object): boolean {
    return changesRestoreRequestSchema.safeParse({ things: [thing] }).success;
}

describe('what a window may ask of the history', () => {
    it('names a change only by a whole id', () => {
        expect(changeIdSchema.safeParse(ID).success).toBe(true);
        expect(changeIdSchema.safeParse('HEAD').success).toBe(false);
        expect(changeIdSchema.safeParse('--output=x').success).toBe(false);
        expect(changeReadRequestSchema.safeParse({ id: 'local', change: 'main~1' }).success).toBe(
            false,
        );
    });

    it('asks for files and pages by number, never by path', () => {
        const file = { id: 'local', change: ID, file: 0 };

        expect(changeDiffRequestSchema.safeParse({ ...file, view: 'parts' }).success).toBe(true);
        expect(changeDiffRequestSchema.safeParse({ ...file, view: 'raw' }).success).toBe(false);
        expect(changeUndoRequestSchema.safeParse(file).success).toBe(true);
        expect(changeUndoRequestSchema.safeParse({ ...file, paths: ['x'] }).success).toBe(false);
        expect(
            changesListRequestSchema.safeParse({ id: 'local', show: 'all', query: '', limit: 9999 })
                .success,
        ).toBe(false);
        expect(changesPendingRequestSchema.safeParse({ id: '../x' }).success).toBe(false);
    });

    it('refuses a deleted thing whose name would reach outside its folder', () => {
        const here = { workspaceId: 'shop' };

        expect(restoring({ area: 'workspace', ...here })).toBe(true);
        expect(restoring({ area: 'collections', ...here, path: 'orders/show' })).toBe(true);
        expect(restoring({ area: 'doc', ...here, name: 'Guía de inicio.md' })).toBe(true);
        expect(restoring({ area: 'collections', ...here, path: '../../secrets' })).toBe(false);
        expect(restoring({ area: 'environment', ...here, id: '*' })).toBe(false);
        expect(restoring({ area: 'doc', ...here, name: '../x.md' })).toBe(false);
        expect(restoring({ area: 'repo' })).toBe(true);
        expect(restoring({ area: 'globals' })).toBe(false);
    });

    it('names a deleted model or response as the window does, by its name or its folder', () => {
        const here = { workspaceId: 'shop' };

        expect(restoring({ area: 'model', ...here, name: 'Order' })).toBe(true);
        expect(restoring({ area: 'model', ...here, name: 'sales' })).toBe(true);
        expect(restoring({ area: 'model', ...here, name: '../Order' })).toBe(false);
        expect(restoring({ area: 'response', ...here, name: 'NotFound' })).toBe(true);
        expect(restoring({ area: 'response', ...here, name: '../NotFound' })).toBe(false);
    });

    it('puts a title in parts, so the window can say it in its language', () => {
        const title = {
            undoes: null,
            verb: 'delete',
            what: 'request',
            name: '',
            from: '',
            count: 4,
            also: { what: 'folder', count: 2 },
            more: 1,
        };

        expect(changeTitleSchema.safeParse(title).success).toBe(true);
    });

    it('has a double that answers as an origin with no history', async () => {
        const { changes } = createFakeBridge();

        await expect(
            changes.list({ id: 'local', show: 'all', query: '', limit: 1 }),
        ).resolves.toEqual({ ok: true, value: { changes: [], next: null, pending: null } });
        await expect(changes.read({ id: 'local', change: ID })).resolves.toMatchObject({
            value: { id: ID, files: [] },
        });
        await expect(
            changes.diff({ id: 'local', change: ID, file: 0, view: 'parts' }),
        ).resolves.toMatchObject({ ok: true });
        await expect(changes.undo({ id: 'local', change: ID })).resolves.toMatchObject({
            value: { status: 'done' },
        });
        await expect(changes.restore({ things: [] })).resolves.toMatchObject({ ok: true });
        await expect(changes.pending({ id: 'local' })).resolves.toMatchObject({
            value: { pending: null },
        });
    });
});
