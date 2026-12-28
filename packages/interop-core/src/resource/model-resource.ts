import type { ItemOrigin } from '@mandor/schema';

import type { InteropModel } from '../ir/interop-document.js';
import { fingerprintOf } from '../plan/fingerprint-of.js';
import type { ImportResource } from './import-resource.js';

type Said = { schema: string; description?: string | undefined };

/** What a model says, as its file keeps it: its name and its folder are no part of it. */
export function modelSaidOf({ schema, description }: Said): Said {
    return description === undefined || description === '' ? { schema } : { schema, description };
}

/** The hash an import claims a model with: a rename or a move leaves it as it was. */
export function modelFingerprint(model: Said): string {
    return fingerprintOf(modelSaidOf(model));
}

/**
 * A model as the resource an import brings: filed by its name, found again by the key its
 * document files it under, and hashed by what it says.
 */
export function modelResourceOf(
    model: InteropModel & { folder?: readonly string[] | undefined },
    from: Pick<ItemOrigin, 'kind' | 'sourceId'>,
): ImportResource {
    const { name, key = name, folder } = model;
    const said = modelSaidOf(model);
    const named = key.trim() === '' ? name : key;

    return {
        place: 'model',
        itemKind: null,
        route: name,
        name,
        fields: { ...said, ...(folder !== undefined && { folder }) },
        origin: { ...from, key: named, fingerprint: modelFingerprint(model) },
        degradations: [],
    };
}
