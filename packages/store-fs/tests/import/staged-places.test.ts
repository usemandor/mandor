import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { ImportPlanEntry, ResourcePlace } from '@mandor/interop-core';

import { placesOf } from '../../src/import/staged-places.js';

function entry(
    place: ResourcePlace,
    route: string,
    class_: ImportPlanEntry['class'] = 'update',
): ImportPlanEntry {
    return { class: class_, place, route, name: route, resource: null, selected: true };
}

const ROOT = join('repo');

function paths(entries: ImportPlanEntry[]): string[] {
    return placesOf(ROOT, 'ws', entries);
}

describe('the places a plan changes', () => {
    it('takes a whole collection for anything under it, once', () => {
        expect(paths([entry('item', 'api/a'), entry('folder', 'api/f')])).toEqual([
            join('workspaces', 'ws', 'collections', 'api'),
        ]);
    });

    it('takes the order of the collections when one comes or goes', () => {
        expect(paths([entry('collection', 'api', 'removal')])).toEqual([
            join('workspaces', 'ws', 'collections', 'collections.yaml'),
            join('workspaces', 'ws', 'collections', 'api'),
        ]);
    });

    it.each([
        ['connection', 'live', ['connections', 'live.yaml']],
        ['environment', 'prod', ['environments', 'prod.yaml']],
        ['grpc-definition', 'echo', ['grpc-definitions', 'echo.yaml']],
        ['workspace', 'ws', ['workspace.yaml']],
    ] as const)('takes the file of a %s', (place, route, file) => {
        expect(paths([entry(place, route)])).toEqual([join('workspaces', 'ws', ...file)]);
    });

    /** A new doc may bring folders and the order of each level with it. */
    it('takes the whole tree of docs for one of them', () => {
        expect(paths([entry('doc', 'a.md')])).toEqual([join('workspaces', 'ws', 'docs')]);
    });

    it('takes the whole tree of models for a shared response, which is filed in it', () => {
        expect(paths([entry('response', 'NotFound')])).toEqual([
            join('workspaces', 'ws', 'models'),
        ]);
    });

    it('takes the globals from the origin and not from the workspace', () => {
        expect(paths([entry('globals', 'globals')])).toEqual(['globals.yaml']);
    });

    it('takes the two files of a schema', () => {
        const folder = join('workspaces', 'ws', 'graphql-schemas');

        expect(paths([entry('graphql-schema', 'shop')])).toEqual([
            join(folder, 'shop.yaml'),
            join(folder, 'shop.graphql'),
        ]);
    });

    it('takes nothing for what the plan leaves alone', () => {
        const left = { ...entry('item', 'api/a'), selected: false };
        const same = { ...entry('item', 'api/b'), unchanged: true };

        expect(paths([left, same])).toEqual([]);
    });
});
