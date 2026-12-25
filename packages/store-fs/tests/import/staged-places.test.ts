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
    return placesOf(ROOT, 'ws', entries).copied;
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
        ['doc', 'a.md', ['docs', 'a.md']],
        ['workspace', 'ws', ['workspace.yaml']],
    ] as const)('takes the file of a %s', (place, route, file) => {
        expect(paths([entry(place, route)])).toEqual([join('workspaces', 'ws', ...file)]);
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

    it('takes the cookies of an environment that goes, and never copies them', () => {
        const places = placesOf(ROOT, 'ws', [entry('environment', 'old', 'removal')]);

        expect(places.copied).toEqual([join('workspaces', 'ws', 'environments', 'old.yaml')]);
        expect(places.dropped).toEqual([join('.mandor', 'cookies', 'ws', 'old.json')]);
    });

    it('takes nothing for what the plan leaves alone', () => {
        const left = { ...entry('item', 'api/a'), selected: false };
        const same = { ...entry('item', 'api/b'), unchanged: true };

        expect(paths([left, same])).toEqual([]);
    });
});
