import { afterEach, describe, expect, it, vi } from 'vitest';

import { documentRootOf } from '../../src/format/document-root.js';

describe('documentRootOf', () => {
    it('reads the root object of a JSON text', () => {
        expect(documentRootOf('{"openapi": "3.1.0"}')).toEqual({ openapi: '3.1.0' });
    });

    it('reads the root object of a YAML text', () => {
        expect(documentRootOf('asyncapi: 3.0.0\ninfo:\n  title: Pasarela\n')).toEqual({
            asyncapi: '3.0.0',
            info: { title: 'Pasarela' },
        });
    });

    /** A console somebody writes to fails the test: a key that is a list is one the parser warns of. */
    it('keeps to itself what the parser only warns of', () => {
        expect(documentRootOf('openapi: 3.1.0\n? [a, b]\n: 1\n')).toEqual({
            openapi: '3.1.0',
            '[ a, b ]': 1,
        });
    });

    it('answers null for a text that holds no object at its root', () => {
        expect(documentRootOf('[1, 2]')).toBeNull();
        expect(documentRootOf('just words')).toBeNull();
        expect(documentRootOf('')).toBeNull();
    });

    it('answers null for a text neither format can read', () => {
        expect(documentRootOf('a: [unclosed')).toBeNull();
    });
});

describe('the same text asked for by every format in turn', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    /** Every format sniffs the file in turn: a recording of a hundred megabytes is read once. */
    it('is read once while the formats ask, and let go once they are done', async () => {
        const parse = vi.spyOn(JSON, 'parse');
        const text = '{"log": {"entries": []}}';

        expect(documentRootOf(text)).toBe(documentRootOf(text));
        expect(parse).toHaveBeenCalledTimes(1);

        await Promise.resolve();
        documentRootOf(text);

        expect(parse).toHaveBeenCalledTimes(2);
    });
});
