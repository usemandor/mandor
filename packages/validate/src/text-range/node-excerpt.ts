import type { Node, NodeType } from 'jsonc-parser';

/** One member of a list or an object as it is written: its key, when it has one, and its value. */
type Member = [key: string | null, value: Node];

function membersOfArray(node: Node): Member[] {
    return (node.children ?? []).map((child) => [null, child]);
}

/** Read as the parser reads an object: the last of a repeated key stands, ordered as JSON does. */
function membersOfObject(node: Node): Member[] {
    const properties = (node.children ?? []).flatMap((property) => {
        const [key, value] = property.children ?? [];

        return value === undefined ? [] : [[String(key?.value), value] as const];
    });

    return Object.entries(Object.fromEntries(properties));
}

function keyOf(key: string | null, room: number): string {
    return key === null ? '' : `${JSON.stringify(key.slice(0, room))}:`;
}

function listOf(members: Member[], [open, close]: [string, string], room: number): string {
    let text = open;

    for (const [index, [key, value]] of members.entries()) {
        if (text.length >= room) {
            return text;
        }

        text += `${index === 0 ? '' : ','}${keyOf(key, room)}`;
        text += written(value, room - text.length);
    }

    return `${text}${close}`;
}

function objectText(node: Node, room: number): string {
    return listOf(membersOfObject(node), ['{', '}'], room);
}

function arrayText(node: Node, room: number): string {
    return listOf(membersOfArray(node), ['[', ']'], room);
}

/** How a value that holds others is written; any other is written as it is. */
const TEXT_OF_TYPE: Partial<Record<NodeType, (node: Node, room: number) => string>> = {
    object: objectText,
    array: arrayText,
};

function scalarText(node: Node, room: number): string {
    const value: unknown = node.value;

    return JSON.stringify(typeof value === 'string' ? value.slice(0, Math.max(room, 0)) : value);
}

/** The node as compact JSON, written no further than about `room`. */
function written(node: Node, room: number): string {
    return (TEXT_OF_TYPE[node.type] ?? scalarText)(node, room);
}

/**
 * The first `limit` characters of a value as compact JSON. A value can be the whole document, and
 * one rule broken in each of its members asks for it that many times: no more of it is written
 * than what is read.
 */
export function excerptOf(node: Node, limit: number): string {
    return written(node, limit).slice(0, limit);
}
