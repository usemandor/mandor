import type { AddressTarget } from '../address/address-targets.js';
import { componentNames } from '../named-model/model-names.js';

/**
 * A target with its models and shared responses; one an address narrows to part of its tree has
 * none to tell.
 */
export async function withComponents(target: AddressTarget): Promise<AddressTarget> {
    const { found, places } = target;

    if (!places.some(({ path }) => path === null)) {
        return target;
    }

    const [models, responses] = await Promise.all([
        componentNames(found.repo.root, found.workspace.id, 'model'),
        componentNames(found.repo.root, found.workspace.id, 'response'),
    ]);

    return { ...target, models, responses };
}
