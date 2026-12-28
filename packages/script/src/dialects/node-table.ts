import type { AnyNode } from 'acorn';

/** The node of one type. */
type Of<Type extends AnyNode['type']> = Extract<AnyNode, { type: Type }>;

/** What to make of a node, chosen by its type. */
export type NodeTable<Extra extends unknown[], Result> = ReadonlyMap<
    string,
    (node: AnyNode, ...extra: Extra) => Result | undefined
>;

function isA<Type extends AnyNode['type']>(node: AnyNode, type: Type): node is Of<Type> {
    return node.type === type;
}

/** An entry of such a table: what `of` makes of a node of one type, which it is given as such. */
export function on<Type extends AnyNode['type'], Extra extends unknown[], Result>(
    type: Type,
    of: (node: Of<Type>, ...extra: Extra) => Result,
): [string, (node: AnyNode, ...extra: Extra) => Result | undefined] {
    return [type, (node, ...extra) => (isA(node, type) ? of(node, ...extra) : undefined)];
}

/** What a table makes of a node: nothing for no node, or for a type it has not. */
export function byType<Extra extends unknown[], Result>(
    table: NodeTable<Extra, Result>,
    node: AnyNode | null | undefined,
    ...extra: Extra
): Result | undefined {
    return node ? table.get(node.type)?.(node, ...extra) : undefined;
}

/** The same for a table of lists, which is empty where the table says nothing. */
export function listOf<Item>(
    table: NodeTable<[], readonly Item[]>,
    node: AnyNode | null | undefined,
): readonly Item[] {
    return byType(table, node) ?? [];
}
