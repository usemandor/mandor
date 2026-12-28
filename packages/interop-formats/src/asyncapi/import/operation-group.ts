import {
    type ImportResource,
    type InteropDocument,
    type InteropOperation,
    isRecord,
} from '@mandor/interop-core';

import { domainOfTag } from '../document/group-tag.js';

/**
 * The group an operation belongs to: the domain the document declares, or the first plain tag it
 * carries — the operation's own tags first, the message's as a fallback. The group is what the
 * import names the folder after; with nothing to tag it, the operation belongs to none.
 */
export function operationGroupOf(operation: InteropOperation): string | undefined {
    const tags = tagsOfOperation(operation);

    for (const tag of tags) {
        const domain = domainOfTag(tag);

        if (domain !== undefined) {
            return domain;
        }
    }

    return tags.find((tag) => !tag.includes(':') && tag.trim() !== '');
}

/** The folder of a group: its doc is what the tags of the document say of it. */
export function folderResourceOf(
    name: string,
    route: string,
    document: InteropDocument,
): ImportResource {
    const description = document.groups?.find((group) => group.path[0] === name)?.description;

    return {
        place: 'folder',
        itemKind: null,
        route,
        name,
        fields: { name, ...(description === undefined ? {} : { description }) },
        origin: { kind: 'asyncapi', sourceId: document.sourceId },
        degradations: [],
    };
}

/** The plain tags left once one opened the folder: the item keeps them. */
export function tagsBesideGroup(operation: InteropOperation, group: string | undefined): string[] {
    return [...new Set(tagsOfOperation(operation))].filter(
        (tag) => tag !== group && !tag.includes(':') && tag.trim() !== '',
    );
}

function tagsOfOperation(operation: InteropOperation): string[] {
    return [
        ...tagNamesOf(operation.extras['tags']),
        ...tagNamesOf(operation.message?.extras['tags']),
    ];
}

function tagNamesOf(value: unknown): string[] {
    const entries: unknown[] = Array.isArray(value) ? value : [];

    return entries
        .map(tagNameOf)
        .filter((name): name is string => typeof name === 'string' && name.length > 0);
}

/** A tag travels as the object the format asks for, though a bare string says the same. */
function tagNameOf(entry: unknown): unknown {
    if (isRecord(entry)) {
        return entry['name'];
    }

    return entry;
}
