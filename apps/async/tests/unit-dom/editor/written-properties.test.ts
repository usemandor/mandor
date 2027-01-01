import { describe, expect, it } from 'vitest';

import { writtenProperties } from '../../../src/renderer/editor/written-properties.js';

describe('what a message keeps of its properties', () => {
    it('drops the empty texts and lists', () => {
        expect(
            writtenProperties({ contentType: 'a', responseTopic: '', userProperties: [] }),
        ).toEqual({ contentType: 'a' });
    });

    it('keeps no record when nothing says anything', () => {
        expect(writtenProperties({ correlationData: '' })).toBeUndefined();
    });
});
