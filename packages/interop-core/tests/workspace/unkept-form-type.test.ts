import { describe, expect, it } from 'vitest';

import { detailLossesOf } from '../../src/workspace/unkept-details.js';

function noteOf(field: Record<string, unknown>): unknown[] {
    const row = { key: 'a', value: '1', enabled: true, ...field };

    return detailLossesOf(
        { body: { type: 'form', fields: [row] } },
        { fileFieldContentType: 'fileFieldTypeDropped' },
    );
}

describe('the content type of a field a format cannot keep', () => {
    it('is told of a file that names one, and of no text that does', () => {
        expect(noteOf({ kind: 'file', contentType: 'image/png' })).toEqual([
            'fileFieldTypeDropped',
        ]);
        expect(noteOf({ kind: 'file' })).toEqual([]);
        expect(noteOf({ kind: 'text', contentType: 'application/json' })).toEqual([]);
    });
});
