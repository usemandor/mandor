import { describe, expect, it } from 'vitest';

import { fileEntries } from '../../src/lib/file-entries.js';
import { summaryOf } from '../support/conflict-fixtures.js';

describe('the files under the place each sits in (file-entries)', () => {
    it('groups them by area, workspace and collection, in the order they turn up', () => {
        const environment = summaryOf({
            id: 'b',
            entity: { area: 'environment', workspaceId: 'payments', id: 'prod' },
            place: { workspace: 'Payments' },
        });
        const entries = fileEntries([summaryOf(), environment, summaryOf({ id: 'c' })]);

        expect(entries.map((entry) => entry.kind)).toEqual([
            'group',
            'file',
            'file',
            'group',
            'file',
        ]);
        expect(entries[3]).toMatchObject({ area: 'environment', collection: '' });
    });

    it('files the shared responses with the models', () => {
        const model = summaryOf({
            id: 'm',
            entity: { area: 'model', workspaceId: 'payments', name: 'Order' },
            place: { workspace: 'Payments' },
        });
        const response = summaryOf({
            id: 'r',
            entity: { area: 'response', workspaceId: 'payments', name: 'NotFound' },
            place: { workspace: 'Payments' },
        });
        const entries = fileEntries([model, response]);

        expect(entries.map((entry) => entry.kind)).toEqual(['group', 'file', 'file']);
        expect(entries[0]).toMatchObject({ area: 'model' });
    });
});
