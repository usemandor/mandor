import { getLocation, type Location } from 'jsonc-parser';

/** The stretch of a text a name is written in, quotes apart. */
export type NamePlace = { from: number; to: number };

/** Whether the value of a path names another schema: a `$ref`, or what a discriminator maps to. */
function namesAt({ path }: Location): boolean {
    return path.at(-1) === '$ref' || (path.at(-2) === 'mapping' && path.at(-3) === 'discriminator');
}

/**
 * Where the name being written at an offset stands, for a list of names to replace it; nothing
 * anywhere else. A string still open is read to where it stops.
 */
export function namePlaceAt(text: string, offset: number): NamePlace | undefined {
    const location = getLocation(text, offset);
    const { previousNode } = location;

    if (previousNode?.type !== 'string' || location.isAtPropertyKey || !namesAt(location)) {
        return undefined;
    }

    const end = previousNode.offset + previousNode.length;
    const closed = previousNode.length > 1 && text[end - 1] === '"';
    const from = previousNode.offset + 1;
    const to = closed ? end - 1 : end;

    return offset < from || offset > to ? undefined : { from, to };
}
