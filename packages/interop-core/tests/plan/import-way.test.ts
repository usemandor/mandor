import { describe, expect, it } from 'vitest';

import {
    asCopy,
    degradation,
    IMPORT_WAYS,
    replacing,
    type ImportPlan,
    type ImportPlanEntry,
    type ImportResource,
    type ResourcePlace,
} from '../../src/index.js';

function resource(
    place: ResourcePlace,
    route: string,
    sourceId = 'shop',
    fields: Record<string, unknown> = {},
): ImportResource {
    return {
        place,
        itemKind: place === 'item' ? 'http' : null,
        route,
        name: route,
        fields,
        origin: { kind: 'postman', sourceId, fingerprint: `of-${route}` },
        degradations: [],
    };
}

function minting(): () => string {
    let count = 0;

    return () => {
        count += 1;

        return `new-${String(count)}`;
    };
}

describe('asCopy', () => {
    const named = () => ({ name: (name: string) => `${name} (copy)`, mint: minting() });

    it('gives each source another id, the same for all it wrote', () => {
        const copies = asCopy(
            [
                resource('collection', 'shop'),
                resource('item', 'shop/a'),
                resource('environment', 'prod', 'env'),
            ],
            named(),
        );

        expect(copies.map((each) => each.origin.sourceId)).toEqual(['new-1', 'new-1', 'new-2']);
        expect(copies.map((each) => each.origin.fingerprint)).toEqual([
            'of-shop',
            'of-shop/a',
            'of-prod',
        ]);
    });

    it('renames what stands on its own, and its name field with it', () => {
        const copies = asCopy(
            [
                resource('collection', 'shop', 'shop', { name: 'shop' }),
                resource('environment', 'prod', 'shop', { name: 'prod' }),
                resource('connection', 'live', 'shop', { name: 'live' }),
                resource('graphql-schema', 'api', 'shop', { name: 'api' }),
            ],
            named(),
        );

        expect(copies.map((each) => [each.name, each.fields['name']])).toEqual([
            ['shop (copy)', 'shop (copy)'],
            ['prod (copy)', 'prod (copy)'],
            ['live (copy)', 'live (copy)'],
            ['api (copy)', 'api (copy)'],
        ]);
    });

    it('leaves the names of what hangs from them', () => {
        const copies = asCopy(
            [
                resource('folder', 'shop/f'),
                resource('item', 'shop/a'),
                resource('doc', 'readme.md'),
            ],
            named(),
        );

        expect(copies.map((each) => each.name)).toEqual(['shop/f', 'shop/a', 'readme.md']);
    });

    it('is one of the three ways', () => {
        expect(IMPORT_WAYS).toEqual(['update', 'replace', 'copy']);
    });
});

function entry(
    class_: ImportPlanEntry['class'],
    place: ResourcePlace,
    extra: Partial<ImportPlanEntry> = {},
): ImportPlanEntry {
    return {
        class: class_,
        place,
        route: `${class_}-${place}`,
        name: 'x',
        resource: null,
        selected: false,
        ...extra,
    };
}

function selectedIn(entries: ImportPlanEntry[]): boolean[] {
    const plan: ImportPlan = { identity: null, entries };

    return replacing(plan).entries.map((each) => each.selected);
}

describe('replacing', () => {
    it('lets in what was edited and what goes', () => {
        expect(
            selectedIn([
                entry('update', 'item'),
                entry('add', 'item'),
                entry('removal', 'item', { edited: true }),
                entry('removal', 'connection'),
                entry('removal', 'graphql-schema'),
                entry('removal', 'workspace'),
            ]),
        ).toEqual([true, true, true, true, true, true]);
    });

    it('leaves out a conflict and what the app keeps no place for', () => {
        const leftOut = degradation('leftOutRequests');

        expect(selectedIn([entry('conflict', 'item'), entry('add', 'item', { leftOut })])).toEqual([
            false,
            false,
        ]);
    });

    it('never ticks a removal that takes what a person keeps inside it', () => {
        expect(
            selectedIn([
                entry('removal', 'collection'),
                entry('removal', 'folder'),
                entry('removal', 'environment'),
            ]),
        ).toEqual([false, false, false]);
    });

    it('writes an environment again, whose fingerprint says nothing of its values', () => {
        const plan = replacing({
            identity: null,
            entries: [
                entry('update', 'environment', { unchanged: true }),
                entry('update', 'item', { unchanged: true }),
            ],
        });

        expect(plan.entries.map((each) => each.unchanged)).toEqual([undefined, true]);
    });
});
