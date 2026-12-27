import { isRecord } from '@mandor/interop-core';

import { mapSubschemas, type Schema } from '../document/schema-walk.js';

/** The keywords that give a schema an address of its own: what is inside reads from there. */
const ADDRESSES = ['$id', '$anchor', '$dynamicAnchor'];

/** The characters a component is not named with, in a title written for people. */
const UNNAMEABLE = /[^a-zA-Z0-9._-]+/gu;

/**
 * The title that says a schema is a model, told the name it hangs from. A title that only repeats
 * that name, as some generators write on every field, labels the field and names no model.
 */
export function modelTitle(node: Schema, label: string | undefined): string | undefined {
    const title = node['title'];

    if (typeof title !== 'string' || title.trim() === '') {
        return undefined;
    }

    const isLabel = label !== undefined && plain(title) === plain(label);

    return isLabel && node['properties'] === undefined && node['enum'] === undefined
        ? undefined
        : title;
}

/** The title as the name of a component: its letters without accents, the rest one `_`. */
export function titleName(title: string): string {
    const bare = title.normalize('NFD').replace(/\p{M}/gu, '');

    return bare.replace(UNNAMEABLE, '_').replace(/^_+|_+$/gu, '') || 'Schema';
}

/** Whether a schema, or one inside it, has an address of its own. */
export function hasAddress(node: unknown): boolean {
    if (!isRecord(node)) {
        return false;
    }

    let found = ADDRESSES.some((key) => node[key] !== undefined);

    mapSubschemas(node, (child) => {
        found ||= hasAddress(child);

        return child;
    });

    return found;
}

/** The name of the property a schema hangs under, when it hangs under one. */
export function labelOf([key, name]: readonly string[]): string | undefined {
    if (key !== 'properties') {
        return undefined;
    }

    return name;
}

function plain(text: string): string {
    return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}
