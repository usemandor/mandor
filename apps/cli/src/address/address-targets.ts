import { type LoadWarning, readCollectionTree } from '@mandor/store-fs';

import type { FoundWorkspace } from '../repos/repo-workspaces.js';
import type { Address, Placed } from './address.js';

/** A workspace an address holds, the places it reaches in its tree, and what the tree lacked. */
export type AddressTarget = {
    found: FoundWorkspace;
    places: Placed[];
    warnings: LoadWarning[];
    /** The names of its models and shared responses, when whoever lists it whole tells them too. */
    models?: string[];
    responses?: string[];
};

/** Reads the tree of every workspace the address holds and finds its places in each one. */
export async function addressTargets(
    found: readonly FoundWorkspace[],
    address: Address,
): Promise<AddressTarget[]> {
    const holding = found.filter(({ workspace }) => address.holds(workspace));

    return Promise.all(
        holding.map(async (each) => {
            const tree = await readCollectionTree(each.repo.root, each.workspace.id);

            const places = address.place(tree.nodes, each.workspace);

            return { found: each, places, warnings: tree.warnings };
        }),
    );
}
