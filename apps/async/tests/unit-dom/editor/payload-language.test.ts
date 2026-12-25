import { describe, expect, it } from 'vitest';

import { payloadLanguage } from '../../../src/renderer/editor/payload-language.js';

/** The size the settings start at. */
const LIMIT = 5 * 1_048_576;

describe('payloadLanguage', () => {
    /** A declared type is a decision: the editor obeys it whatever the draft looks like. */
    it('writes a payload declared as json with comments allowed', () => {
        expect(payloadLanguage('json', '{"id":1}', LIMIT)).toBe('jsonc');
        expect(payloadLanguage('json', 'not json yet', LIMIT)).toBe('jsonc');
    });

    it('reads a payload declared as text, because text declares nothing', () => {
        expect(payloadLanguage('text', '{"id":1}', LIMIT)).toBe('jsonc');
        expect(payloadLanguage('text', '<note><to>Ana</to></note>', LIMIT)).toBe('xml');
        expect(payloadLanguage('text', 'hello', LIMIT)).toBe('plaintext');
    });

    /** A hex view is read-only and the person is here to type: a draft is never shown as bytes. */
    it('never shows a draft as bytes, however it will be sent', () => {
        expect(payloadLanguage('binary', '{"id":1}', LIMIT)).toBe('plaintext');
        expect(payloadLanguage('text', 'a\u0000b', LIMIT)).toBe('plaintext');
    });

    /** Reading a draft of megabytes on every key parsed all of it: 42 ms a key at 5 MB. */
    it('reads nothing of a draft past the size the editor colours, and colours none of it', () => {
        const big = `[${'1,'.repeat(LIMIT / 2)}1]`;

        expect(payloadLanguage('text', big, LIMIT)).toBe('plaintext');
        expect(payloadLanguage('json', big, LIMIT)).toBe('jsonc');
    });

    it('reads a draft past the shipped size once the limit is raised', () => {
        const big = `[${'1,'.repeat(LIMIT / 2)}1]`;

        expect(payloadLanguage('text', big, 2 * LIMIT)).toBe('jsonc');
    });
});
