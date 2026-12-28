import type { ItemOrigin } from '@mandor/schema';

import type { InteropModel } from '../ir/interop-document.js';
import { fingerprintOf } from '../plan/fingerprint-of.js';
import type { ImportResource } from './import-resource.js';

/** A model as the resource an import brings: filed by its name and hashed by what it says. */
export function modelResourceOf(
    model: InteropModel & { folder?: readonly string[] | undefined },
    from: Pick<ItemOrigin, 'kind' | 'sourceId'>,
): ImportResource {
    const { name, schema, description, folder } = model;
    const said = { schema, ...(description !== undefined && { description }) };

    return {
        place: 'model',
        itemKind: null,
        route: name,
        name,
        fields: { ...said, ...(folder !== undefined && { folder }) },
        origin: { ...from, fingerprint: fingerprintOf(said) },
        degradations: [],
    };
}
