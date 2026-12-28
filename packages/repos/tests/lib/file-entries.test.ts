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
});
