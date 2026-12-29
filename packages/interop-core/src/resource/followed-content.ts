import { claimTaking, partsOfClaim, CLAIM_WHOLE } from './claim-parts.js';
import {
    type Content,
    GROUPS,
    hashedParts,
    keyedElements,
    LISTS,
    type Piece,
    piecesOf,
    VALUE,
} from './content-parts.js';
import type { PartName } from './part-names.js';

/** What following a document part by part gives. */
export type Followed = {
    content: Content;
    /** What the write claims: what the document says, and of each part that stays, what it said. */
    claim: string;
    /** Whether any part of the document goes in. */
    takes: boolean;
    /** The parts both changed, which stay as the person has them. */
    kept: PartName[];
    /** Whether the person changed something the document says, and not only added to it. */
    edited: boolean;
};

type Sides = Record<'claimed' | 'held' | 'brought', ReadonlyMap<string, string>>;

/** What becomes of one part: the document's goes in, both changed it, or what stands stays. */
function verdictOf(id: string, { claimed, held, brought }: Sides): 'take' | 'clash' | 'stay' {
    const [was, is, says] = [claimed.get(id), held.get(id), brought.get(id)];

    if (says === was || says === is) {
        return 'stay';
    }

    return is === was && !losesTyped(id, { claimed, held, brought }) ? 'take' : 'clash';
}

/** A part the document says, which the person has some other way. */
function isEdited(id: string, { claimed, held, brought }: Sides): boolean {
    return claimed.has(id) && held.get(id) !== claimed.get(id) && held.get(id) !== brought.get(id);
}

/** A row the document drops takes with it nothing a person typed there. */
function losesTyped(id: string, { claimed, held, brought }: Sides): boolean {
    const typed = `${id}${VALUE}`;

    return !brought.has(id) && held.get(typed) !== claimed.get(typed);
}

/** The keys of a part that is no element of a list. */
function keysOf(id: string): readonly string[] {
    const name = decodeURIComponent(id);

    return GROUPS[name] ?? [name];
}

type Lists = { name: string; held: Content; brought: Content; taken: ReadonlySet<string> };

/** One element with the parts the document takes of it; undefined when it goes. */
function elementOf(
    id: string,
    element: Record<string, unknown>,
    {
        taken,
        brought,
    }: { taken: ReadonlySet<string>; brought: Map<string, Record<string, unknown>> },
): Record<string, unknown> | undefined {
    const meta = taken.has(id) ? brought.get(id) : element;
    const typed = taken.has(`${id}${VALUE}`) ? (brought.get(id) ?? element) : element;

    if (meta === undefined || meta === typed) {
        return meta;
    }

    return { ...only(meta, (key) => !TYPED.has(key)), ...only(typed, (key) => TYPED.has(key)) };
}

/** What a person types in a row. */
const TYPED: ReadonlySet<string> = new Set(['value', 'enabled']);

function only(
    row: Record<string, unknown>,
    keeps: (key: string) => boolean,
): Record<string, unknown> {
    return Object.fromEntries(Object.entries(row).filter(([key]) => keeps(key)));
}

/** A list in the order the person has it, the elements the document adds after. */
function listOf({ name, held, brought, taken }: Lists): unknown[] {
    const standing = keyedElements(held[name], name);
    const coming = keyedElements(brought[name], name);
    const stays = [...standing].flatMap(
        ([id, element]) => elementOf(id, element, { taken, brought: coming }) ?? [],
    );
    const added = [...coming].flatMap(([id, element]) =>
        standing.has(id) || !taken.has(id) ? [] : [element],
    );

    return [...stays, ...added];
}

/** What stands with each part the document takes written over it. */
function applied(held: Content, brought: Content, taken: ReadonlySet<string>): Content {
    const [listed, plain] = partition([...taken], (id) => id.includes('/'));
    const replaced = new Set(plain.flatMap(keysOf));
    const lists = Object.entries(LISTS).flatMap(([name, kind]) =>
        listed.some((id) => id.startsWith(`${kind?.prefix ?? name}/`)) ? [name] : [],
    );

    return {
        ...only(held, (key) => !replaced.has(key)),
        ...only(brought, (key) => replaced.has(key)),
        ...Object.fromEntries(lists.map((name) => [name, listOf({ name, held, brought, taken })])),
    };
}

function partition<Item>(items: Item[], test: (item: Item) => boolean): [Item[], Item[]] {
    return [items.filter(test), items.filter((item) => !test(item))];
}

/** What one part is called, by whoever still has it. */
function labelOf(id: string, sides: Map<string, Piece>[]): PartName {
    const found = sides.map((side) => side.get(id)?.label).find((label) => label !== undefined);

    return found ?? { part: 'other' };
}

/** The name of each part, said once. */
function labelsOf(ids: readonly string[], ...sides: Map<string, Piece>[]): PartName[] {
    const labels = ids.map((id) => labelOf(id, sides));

    return [...new Map(labels.map((label) => [JSON.stringify(label), label])).values()];
}

/**
 * What a document that changed leaves of a request or a connection a person edited since it came
 * in: each part they had not touched takes what the document says now, and each one they had
 * stays theirs. What the document never said, theirs from the start, is left where it is.
 */
export function followedContent(
    { claimed, brought: claim }: { claimed: string; brought: string },
    held: Content,
    brought: Content,
): Followed {
    const sides = {
        claimed: partsOfClaim(claimed),
        held: hashedParts(held),
        brought: hashedParts(brought),
    };
    const ids = [
        ...new Set([...sides.claimed.keys(), ...sides.held.keys(), ...sides.brought.keys()]),
    ].filter((id) => id !== CLAIM_WHOLE);
    const verdicts = Map.groupBy(ids, (id) => verdictOf(id, sides));
    const taken = verdicts.get('take') ?? [];
    const clashed = verdicts.get('clash') ?? [];
    const content = taken.length === 0 ? held : applied(held, brought, new Set(taken));

    return {
        content,
        claim: claimTaking(claim, claimed, clashed),
        takes: taken.length > 0,
        kept: labelsOf(clashed, piecesOf(held), piecesOf(brought)),
        edited: ids.some((id) => isEdited(id, sides)),
    };
}
