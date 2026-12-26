import { describe, expect, it } from 'vitest';

import type { ImportArea } from '../../src/import/import-area.js';
import {
    importAddRequestSchema,
    importAddResultSchema,
    importForgetRequestSchema,
    importRetryRequestSchema,
    importStartRequestSchema,
} from '../../src/import/import-tray.js';
import { defaultImport } from '../../src/testing/default-import.js';

const door = { scope: 'collection', workspaceId: 'shop' };

describe('the calls of the window', () => {
    it('has one for each thing done with the list', async () => {
        const area: ImportArea = defaultImport();

        await expect(area.rows()).resolves.toEqual({ ok: true, value: { rows: [] } });
        await expect(area.add({ door: { scope: 'workspace' }, from: 'files' })).resolves.toEqual({
            ok: true,
            value: { added: 0 },
        });
    });
});

describe('the request to add documents', () => {
    it.each(['files', 'folder'])('asks main for the dialog of %s', (from) => {
        expect(importAddRequestSchema.safeParse({ door, from }).success).toBe(true);
    });

    it('carries what was dropped by path, by text or by size', () => {
        const from = [
            { path: '/a.json' },
            { name: 'b.json', text: '{}' },
            { name: 'c', megabytes: 300 },
        ];
        const request = importAddRequestSchema.parse({ door: { scope: 'workspace' }, from });

        expect(request.from).toEqual(from);
    });

    it('refuses a path beside a text, and a door without its workspace', () => {
        const both = { door, from: [{ path: '/a', name: 'a', text: '' }] };
        const nowhere = { door: { scope: 'collection' }, from: 'files' };

        expect(importAddRequestSchema.safeParse(both).success).toBe(false);
        expect(importAddRequestSchema.safeParse(nowhere).success).toBe(false);
    });

    it.each([{ added: 3 }, { added: null }, { added: null, over: 1024 }])(
        'answers how many rows, or why there is none (%j)',
        (value) => {
            expect(importAddResultSchema.parse({ ok: true, value })).toEqual({ ok: true, value });
        },
    );
});

describe('the requests over rows', () => {
    it('name each row by its id, and say how one enters', () => {
        const start = { documents: [{ id: 'r1', way: 'copy' }] };

        expect(importStartRequestSchema.parse(start)).toEqual(start);
        expect(importRetryRequestSchema.safeParse({ id: '' }).success).toBe(false);
        expect(importForgetRequestSchema.parse({ ids: ['r1'] })).toEqual({ ids: ['r1'] });
    });

    it('may let go of all that was not started, and of nothing else by a word', () => {
        const unstarted = { ids: 'unstarted' };

        expect(importForgetRequestSchema.parse(unstarted)).toEqual(unstarted);
        expect(importForgetRequestSchema.safeParse({ ids: 'all' }).success).toBe(false);
    });

    it('refuses a way nobody offers', () => {
        const start = { documents: [{ id: 'r1', way: 'merge' }] };

        expect(importStartRequestSchema.safeParse(start).success).toBe(false);
    });
});
