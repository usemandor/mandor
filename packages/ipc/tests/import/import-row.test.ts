import { describe, expect, it } from 'vitest';

import {
    importRowsChangedSchema,
    importRowSchema,
    importRowsResultSchema,
    type ImportRow,
} from '../../src/import/import-row.js';
import { CHANNELS } from '../../src/index.js';

const ROW: ImportRow = {
    id: 'r1',
    file: 'shop.json',
    name: 'Shop',
    state: 'done',
    format: 'postman',
    holds: 'collection',
    here: false,
    notes: [{ code: 'variableNameUnusable', values: { name: 'a b' } }],
    written: { done: 3, total: 3 },
    problem: null,
    landed: { workspaceId: 'shop', collection: 'k3m9x2q7a4bd' },
};

describe('a row of the list of documents', () => {
    it('crosses whole', () => {
        expect(importRowSchema.parse(ROW)).toEqual(ROW);
    });

    it('carries no path, no text and no plan', () => {
        for (const extra of [{ path: 'C:/a.json' }, { text: '{}' }, { plan: {} }]) {
            expect(importRowSchema.safeParse({ ...ROW, ...extra }).success).toBe(false);
        }
    });

    it('is pushed with the ids that left the list', () => {
        const push = { rows: [ROW], gone: ['r2'] };

        expect(CHANNELS.importRowsChanged).toBe('import:rows-changed');
        expect(importRowsChangedSchema.parse(push)).toEqual(push);
    });

    it('is answered in a list for a window that loads again', () => {
        const answer = { ok: true, value: { rows: [ROW] } };

        expect(importRowsResultSchema.parse(answer)).toEqual(answer);
    });
});
