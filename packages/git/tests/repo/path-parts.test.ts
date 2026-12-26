import { describe, expect, it } from 'vitest';

import { pathParts } from '../../src/repo/path-parts.js';

describe('the paths one call of git can name', () => {
    it('are all of them, in their order, while they fit', () => {
        expect(pathParts(['b.yaml', 'a.yaml'])).toEqual([['b.yaml', 'a.yaml']]);
        expect(pathParts([])).toEqual([]);
    });

    it('are split where the next one would not fit', () => {
        const paths = Array.from({ length: 5 }, (_, at) => String(at).repeat(7000));

        expect(pathParts(paths).map((part) => part.length)).toEqual([2, 2, 1]);
        expect(pathParts(paths).flat()).toEqual(paths);
    });

    it('are one alone when it takes more room than there is', () => {
        const long = 'a'.repeat(20_000);

        expect(pathParts(['b', long, 'c'])).toEqual([['b'], [long], ['c']]);
    });
});
