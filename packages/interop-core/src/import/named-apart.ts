import { nameOr } from './resource-parts.js';

/**
 * Things of one kind with names that tell them apart. Two collections of one name would file in
 * the same directory, and two messages of one name would be one key of a document: the later
 * takes `(2)`. What has no name takes the fallback.
 */
export function namedApart<T extends { name: string }>(
    things: readonly T[],
    fallback: string,
): T[] {
    const taken = new Set<string>();

    return things.map((thing) => {
        const name = firstNameThat(nameOr(thing.name, fallback), (each) => !taken.has(each));

        taken.add(name);

        return { ...thing, name };
    });
}

/** The one name no object holds as a key like any other: whoever reads the document loses it. */
const UNHOLDABLE = '__proto__';

/** The first of `name`, `name (2)`, `name (3)`… that suits and that a document can hold as a key. */
export function firstNameThat(
    name: string,
    suits: (candidate: string) => boolean = () => true,
): string {
    let candidate = name;
    let count = 2;

    while (candidate === UNHOLDABLE || !suits(candidate)) {
        candidate = `${name} (${String(count)})`;
        count += 1;
    }

    return candidate;
}
