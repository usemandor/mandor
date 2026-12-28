import { expect } from 'vitest';

import {
    asCopy,
    collectionFingerprint,
    collectionHomes,
    fingerprintOf,
    replacing,
    type ImportPlan,
    type ImportResource,
    type ImportWay,
} from '@mandor/interop-core';

import { applyImportPlan, buildImportPlan, standingCollections } from '../../src/index.js';

const SHOP = { kind: 'postman', sourceId: 'shop' } as const;

type Brought = Pick<ImportResource, 'place' | 'route' | 'name' | 'fields'>;

/** One resource of the `shop` document, as its reader would hand it over. */
export function of(brought: Brought, fingerprint: string): ImportResource {
    return {
        ...brought,
        itemKind: brought.place === 'item' ? 'request' : null,
        origin: { ...SHOP, key: brought.route, fingerprint },
        degradations: [],
    };
}

export function collection(fields: Record<string, unknown> = {}): ImportResource {
    const all = { name: 'API', ...fields };

    return of(
        { place: 'collection', route: 'api', name: 'API', fields: all },
        collectionFingerprint(all),
    );
}

export function folder(route: string): ImportResource {
    return of({ place: 'folder', route, name: 'Old', fields: {} }, fingerprintOf({}));
}

export function item(route: string, url: string): ImportResource {
    const name = route.slice(route.lastIndexOf('/') + 1);
    const fields = { method: 'GET', url };

    return of({ place: 'item', route, name, fields }, fingerprintOf({ name, ...fields }));
}

/** A plan that adds these on the routes they name, as one put together by hand. */
export function adding(...resources: ImportResource[]): ImportPlan {
    return {
        identity: null,
        entries: resources.map((resource) => ({
            class: 'add',
            place: resource.place,
            route: resource.route,
            name: resource.name,
            resource,
            selected: true,
        })),
    };
}

function counter(): () => string {
    let count = 0;

    return () => {
        count += 1;

        return `copy-${String(count)}`;
    };
}

type Way = {
    as?: (resources: readonly ImportResource[]) => ImportResource[];
    settle: (plan: ImportPlan) => ImportPlan;
    overEdits: boolean;
};

/** How the window brings a document in, one way or another. */
const WAYS: Record<ImportWay, Way> = {
    update: { settle: (plan) => plan, overEdits: false },
    replace: { settle: replacing, overEdits: true },
    copy: {
        as: (resources) => asCopy(resources, { name: (name) => `${name} (copy)`, mint: counter() }),
        settle: (plan) => plan,
        overEdits: false,
    },
};

async function homesOf(
    root: string,
    resources: readonly ImportResource[],
    way: ImportWay,
): Promise<string[]> {
    const arriving = resources
        .filter((each) => each.place === 'collection')
        .map(({ route, name, origin }) => ({ document: 'doc', route, name, origin }));
    const homes = collectionHomes(arriving, await standingCollections(root, 'shop'));

    return way === 'copy' ? [] : [...(homes.get('doc') ?? [])];
}

/** A plan a person accepted whole, what it left out for being edited too. */
export function everyTicked(plan: ImportPlan): ImportPlan {
    return { ...plan, entries: plan.entries.map((entry) => ({ ...entry, selected: true })) };
}

/** Brings one document into `shop` one of the three ways, and fails on any refused entry. */
export async function bring(
    root: string,
    resources: readonly ImportResource[],
    way: ImportWay,
    ticked: (plan: ImportPlan) => ImportPlan = (plan) => plan,
): Promise<void> {
    const { as, settle, overEdits } = WAYS[way];
    const built = await buildImportPlan(
        root,
        { name: 'API', resources: [...resources] },
        {
            scope: 'collection',
            workspaceId: 'shop',
            stores: ['request'],
            folderSettings: ['auth', 'variables', 'headers', 'description', 'responses'],
            held: new Map(),
            overEdits,
            collections: await homesOf(root, resources, way),
            as,
        },
    );
    const applied = await applyImportPlan(root, 'shop', ticked(settle(built.plan)), { overEdits });

    expect(applied.filter((each) => !each.ok && each.reason !== 'excluded')).toEqual(
        applied.filter((each) => each.reason === 'unchanged'),
    );
}
