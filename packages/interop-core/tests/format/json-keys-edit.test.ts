import { describe, expect, it } from 'vitest';

import { withKeys } from '../../src/format/json-keys-edit.js';

const BLOCK = `{
  "type": "integer",
  "format": "int64",
  "maximum": 50
}`;

describe('editing the keys of a JSON object text', () => {
    it('rewrites a value and leaves the rest of the text as it was', () => {
        expect(withKeys(BLOCK, { maximum: 20 })).toBe(BLOCK.replace('50', '20'));
        expect(withKeys('{"type": "integer",  "maximum":50}', { maximum: 20 })).toBe(
            '{"type": "integer",  "maximum":20}',
        );
    });

    it('adds a key after the last one, spaced as that one is', () => {
        expect(withKeys(BLOCK, { minimum: 1 })).toBe(
            BLOCK.replace('50\n', '50,\n  "minimum": 1\n'),
        );
        expect(withKeys('{"type":"string"}', { default: 'a' })).toBe(
            '{"type":"string","default":"a"}',
        );
        expect(withKeys('{"type": "string"}', { default: 'a' })).toBe(
            '{"type": "string", "default": "a"}',
        );
        expect(withKeys('{}', { type: 'string' })).toBe('{"type":"string"}');
    });

    it('takes a key out with the comma that went with it, wherever it stands', () => {
        expect(withKeys(BLOCK, { type: undefined })).toBe(
            BLOCK.replace('"type": "integer",\n  ', ''),
        );
        expect(withKeys(BLOCK, { maximum: undefined })).toBe(
            BLOCK.replace(',\n  "maximum": 50', ''),
        );
        expect(withKeys('{"type":"string"}', { type: undefined, missing: undefined })).toBe('{}');
    });

    it('lays a list out as the text around it, and keeps a long number as written', () => {
        expect(withKeys(BLOCK, { enum: [1, 2] })).toContain('"enum": [\n    1,\n    2\n  ]');
        expect(withKeys('{"maximum":9223372036854775807}', { minimum: 1 })).toBe(
            '{"maximum":9223372036854775807,"minimum":1}',
        );
    });
});
