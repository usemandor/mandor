import { describe, expect, it } from 'vitest';

import { importPlan } from '../../src/plan/import-plan.js';
import { withoutEmptiedFolders } from '../../src/plan/without-emptied-folders.js';
import type { ExistingResource } from '../../src/resource/existing-resource.js';
import type { ImportResource } from '../../src/resource/import-resource.js';

const origin = { kind: 'openapi', sourceId: 'shop', fingerprint: 'written' } as const;

function folder(route: string): ImportResource {
    return {
        place: 'folder',
        itemKind: null,
        route,
        name: route,
        fields: {},
        origin,
        degradations: [],
    };
}

function request(route: string): ImportResource {
    return { ...folder(route), place: 'item', itemKind: 'request' };
}

function standingAt(resource: ImportResource): ExistingResource {
    const { place, route } = resource;

    return { place, route, name: route, origin, fingerprint: 'written' };
}

/** The routes kept when the document brings `brought` and it lands as `aligned`. */
function kept(
    brought: ImportResource[],
    aligned: ImportResource[] = brought,
    existing: ImportResource[] = [],
): string[] {
    return withoutEmptiedFolders(brought, aligned, existing.map(standingAt)).map(
        ({ route }) => route,
    );
}

describe('the folders a reimport would make for nothing', () => {
    it('leaves out a folder whose requests are all somewhere else already', () => {
        const brought = [folder('shop/tag'), request('shop/tag/list')];
        const aligned = [folder('shop/tag'), request('shop/list')];

        expect(kept(brought, aligned)).toEqual(['shop/list']);
    });

    it('keeps one that still takes something', () => {
        const brought = [folder('shop/tag'), request('shop/tag/list'), request('shop/tag/new')];
        const aligned = [folder('shop/tag'), request('shop/list'), request('shop/tag/new')];

        expect(kept(brought, aligned)).toEqual(['shop/tag', 'shop/list', 'shop/tag/new']);
    });

    it('keeps one the document brings empty, and one the workspace holds already', () => {
        const moved = [folder('shop/tag'), request('shop/tag/list')];
        const aligned = [folder('shop/tag'), request('shop/list')];

        expect(kept([folder('shop/empty')])).toEqual(['shop/empty']);
        expect(kept(moved, aligned, [folder('shop/tag')])).toEqual(['shop/tag', 'shop/list']);
    });

    it('holds nested folders to the same rule', () => {
        const brought = [folder('shop/a'), folder('shop/a/b'), request('shop/a/b/list')];
        const aligned = [folder('shop/a'), folder('shop/a/b'), request('shop/list')];
        const withEmpty = [folder('shop/a'), folder('shop/a/empty')];

        expect(kept(brought, aligned)).toEqual(['shop/list']);
        expect(kept(brought)).toEqual(['shop/a', 'shop/a/b', 'shop/a/b/list']);
        expect(kept(withEmpty)).toEqual(['shop/a', 'shop/a/empty']);
    });

    /** A folder inside a folder, sixty deep: each one is looked at once, not once per folder above. */
    it('leaves out a deep line of folders at once', () => {
        const deep = Array.from({ length: 60 }, (_, depth) => `shop${'/in'.repeat(depth + 1)}`);
        const folders = deep.map(folder);
        const inside = request(`${deep.at(-1) ?? ''}/list`);

        expect(kept([...folders, inside], [...folders, request('shop/list')])).toEqual([
            'shop/list',
        ]);
    });

    /** A loose request leaves under a tag named as its collection, and is found where it was. */
    it('plans no folder for a request found by its key where the person has it', () => {
        const keyed = { ...origin, key: 'list' };
        const plan = importPlan(
            [folder('shop/tag'), { ...request('shop/tag/list'), origin: keyed }],
            [{ ...standingAt(request('shop/list')), origin: keyed }],
            () => 'minted',
        );

        expect(plan.entries.map(({ class: kind, route }) => `${kind}:${route}`)).toEqual([
            'update:shop/list',
        ]);
    });
});
