import { describe, expect, it } from 'vitest';

import { cappedListing } from '../../../src/list/capped-listing.js';
import type { ListedNode, ListedOrigin } from '../../../src/list/listing.js';

function items(folder: string, count: number): ListedNode[] {
    return Array.from({ length: count }, (_, at) => ({
        id: `shop/${folder}/${String(at)}`,
        name: String(at),
        kind: 'item' as const,
    }));
}

function listing(sizes: Record<string, number>): ListedOrigin[] {
    const collections = Object.entries(sizes).map(([name, size]) => ({
        id: `shop/${name}`,
        name,
        kind: 'collection' as const,
        children: items(name, size),
    }));

    return [
        {
            origin: 'Local',
            workspaces: [{ id: 'shop', name: 'Shop', app: 'request', collections }],
        },
    ];
}

describe('a listing of everything', () => {
    it('comes whole while it can be read', () => {
        const origins = listing({ a: 500 });

        expect(cappedListing(origins)).toEqual({ origins });
    });

    it('keeps every folder and says how many items each one left out', () => {
        const shown = cappedListing(listing({ a: 400, b: 150, c: 7 }));
        const folders = shown.origins[0]?.workspaces[0]?.collections ?? [];

        expect(shown).toMatchObject({ itemsOmitted: 57 });
        expect(folders.map((each) => [each.name, each.children?.length, each.omitted])).toEqual([
            ['a', 400, undefined],
            ['b', 100, 50],
            ['c', 0, 7],
        ]);
        expect(shown.hint).toContain('"under"');
    });
});
