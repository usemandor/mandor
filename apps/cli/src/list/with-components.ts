import type { AddressTarget } from '../address/address-targets.js';
import { modelNames } from '../named-model/model-names.js';

/** A target with its models; one an address narrows to part of its tree has none to tell. */
export async function withModels(target: AddressTarget): Promise<AddressTarget> {
    const { found, places } = target;

    if (!places.some(({ path }) => path === null)) {
        return target;
    }

    return { ...target, models: await modelNames(found.repo.root, found.workspace.id) };
}
