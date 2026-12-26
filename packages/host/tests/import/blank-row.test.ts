import { describe, expect, it } from 'vitest';

import { blankRow } from '../../src/import/blank-row.js';

const DOCUMENT = { file: 'a.json', chosen: true, source: { files: [] }, bytes: 1 };

describe('the row of a document nobody has read', () => {
    it('is being read, under the name of its file', () => {
        expect(blankRow(DOCUMENT)).toMatchObject({
            file: 'a.json',
            name: 'a.json',
            state: 'reading',
            here: false,
            problem: null,
        });
        expect(blankRow(DOCUMENT).id).not.toBe(blankRow(DOCUMENT).id);
    });

    it('says why it will not be read when that is known', () => {
        const problem = { code: 'too-big', limit: 1 } as const;

        expect(blankRow({ ...DOCUMENT, problem })).toMatchObject({ state: 'unreadable', problem });
    });
});
