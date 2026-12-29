import { describe, expect, it } from 'vitest';

import { claimOfContent, hashedParts, piecesOf } from '../../src/resource/content-parts.js';
import type { PartName } from '../../src/resource/part-names.js';

const CONTENT = {
    name: 'List',
    method: 'GET',
    url: 'https://a.test/items',
    query: [
        { key: 'limit', value: '', enabled: true },
        { key: 'sort', value: 'name', enabled: false },
    ],
    headers: [],
    settings: {},
    examples: [{ name: '200', status: '200', body: '{}' }],
};

function labels(content: Record<string, unknown>): PartName[] {
    return [...piecesOf(content).values()].map((piece) => piece.label);
}

describe('the parts of what a request says', () => {
    it('names each as a person knows it, and leaves out what says nothing', () => {
        expect(labels(CONTENT)).toEqual([
            { part: 'name' },
            { part: 'url' },
            { part: 'query', detail: 'limit' },
            { part: 'query', detail: 'sort' },
            { part: 'query', detail: 'sort' },
            { part: 'response', detail: '200' },
        ]);
    });

    it('never calls a part by the key its file has for it', () => {
        const written = { environmentId: 'prod', bodyRequired: true, 'x-notes': 'hi' };

        expect(labels(written)).toEqual([
            { part: 'environment' },
            { part: 'body' },
            { part: 'other' },
        ]);
    });

    it('tells a row by its key, apart from what was typed in it', () => {
        const typed = { ...CONTENT, query: [{ key: 'limit', value: '20', enabled: true }] };
        const [before, after] = [hashedParts(CONTENT), hashedParts(typed)];
        const [row] = [...before.keys()].filter((id) => id.startsWith('q/'));

        expect(after.get(row ?? '')).toBe(before.get(row ?? ''));
        expect(after.has(`${row ?? ''}~`)).toBe(true);
    });

    it('counts two rows of one key in turn', () => {
        const twice = { query: [{ key: 'id' }, { key: 'id' }] };

        expect(hashedParts(twice).size).toBe(2);
    });

    it('claims the whole first, then each part in one order', () => {
        const claim = claimOfContent('whole', { url: 'u', description: 'd' });

        expect(claim).toMatch(/^all=whole;URL=[0-9a-f]{6};description=[0-9a-f]{6}$/u);
    });
});
