import { describe, expect, it } from 'vitest';

import type { ItemOrigin } from '@mandor/schema';

import {
    collectionHomes,
    type ArrivingCollection,
    type StandingCollection,
} from '../../src/index.js';

function origin(sourceId: string): ItemOrigin {
    return { kind: 'postman', sourceId };
}

function arriving(document: string, name: string, sourceId = 'shop'): ArrivingCollection {
    return { document, route: name.toLowerCase(), name, origin: origin(sourceId) };
}

function standing(route: string, name: string, sourceId = 'shop'): StandingCollection {
    return { route, name, origin: origin(sourceId) };
}

describe('collectionHomes', () => {
    it('gives each document the collections its source wrote, by name, one each', () => {
        const homes = collectionHomes(
            [arriving('a.json', 'Shop'), arriving('b.json', 'Admin')],
            [standing('admin', 'Admin'), standing('shop', 'Shop')],
        );

        expect([...homes]).toEqual([
            ['a.json', ['shop']],
            ['b.json', ['admin']],
        ]);
    });

    it('takes the only one left of a source for the only one without an owner', () => {
        const homes = collectionHomes(
            [arriving('a.json', 'Shop'), arriving('b.json', 'Blog', 'blog')],
            [standing('shop', 'My renamed shop'), standing('blog', 'My renamed blog', 'blog')],
        );

        expect([...homes]).toEqual([
            ['a.json', ['shop']],
            ['b.json', ['blog']],
        ]);
    });

    it('leaves a document out when two of its source are left and none has its name', () => {
        const homes = collectionHomes(
            [arriving('a.json', 'Shop')],
            [standing('one', 'One'), standing('two', 'Two')],
        );

        expect(homes.size).toBe(0);
    });

    it('gives the one standing to the first of two documents of one source and name', () => {
        const homes = collectionHomes(
            [arriving('a.json', 'Shop'), arriving('a copy.json', 'Shop')],
            [standing('shop', 'Shop')],
        );

        expect([...homes]).toEqual([['a.json', ['shop']]]);
    });

    it('gathers the several collections of one document', () => {
        const homes = collectionHomes(
            [arriving('w.yaml', 'One'), arriving('w.yaml', 'Two')],
            [standing('one', 'One'), standing('two', 'Two')],
        );

        expect(homes.get('w.yaml')).toEqual(['one', 'two']);
    });

    it('never gives a collection to another source, or one a person made', () => {
        const homes = collectionHomes(
            [arriving('a.json', 'Shop')],
            [standing('shop', 'Shop', 'other'), { route: 'mine', name: 'Shop' }],
        );

        expect(homes.size).toBe(0);
    });
});
