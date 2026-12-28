import { describe, expect, it } from 'vitest';

import { bracedPathOf } from '../../src/export/braced-path-of.js';

const ROWS = [{ enabled: true, key: 'petId', value: '7' }];

describe('bracedPathOf', () => {
    it('writes in braces each `:name` of the path that a row names', () => {
        expect(bracedPathOf('/pets/:petId/:other?q=/:petId', ROWS)).toBe(
            '/pets/{petId}/:other?q=/:petId',
        );
    });

    it('writes each of the params a segment holds', () => {
        const rows = [...ROWS, { enabled: true, key: 'kind', value: 'cat' }];

        expect(bracedPathOf('/pets/:petId,:kind/:petId.json', rows)).toBe(
            '/pets/{petId},{kind}/{petId}.json',
        );
    });
});
