import { type Node, parseTree } from 'jsonc-parser';

import { exactJsonText } from './exact-json-text.js';

/**
 * A JSON object text with some of its top keys rewritten, added or taken out, and every other
 * character where it was: the layout of a schema is whoever wrote it. A key given `undefined` is
 * taken out.
 */
export function withKeys(text: string, edits: Readonly<Record<string, unknown>>): string {
    return Object.entries(edits).reduce((next, [key, value]) => withKey(next, key, value), text);
}

function withKey(text: string, key: string, value: unknown): string {
    const tree = parseTree(text);

    if (tree === undefined) {
        return text;
    }

    const properties = tree.children ?? [];
    const at = properties.findLastIndex((each) => each.children?.[0]?.value === key);

    if (value === undefined) {
        return at === -1 ? text : without(text, tree, at);
    }

    const written = properties[at]?.children?.[1];

    if (written === undefined) {
        return appended(text, tree, [key, value]);
    }

    return spliced(text, [written.offset, endOf(written)], laidOut(text, written.offset, value));
}

function endOf({ offset, length }: Node): number {
    return offset + length;
}

function spliced(text: string, [from, to]: readonly [number, number], put: string): string {
    return `${text.slice(0, from)}${put}${text.slice(to)}`;
}

/** A value laid out as the text around `at` is: on its lines, or on the one the text is. */
function laidOut(text: string, at: number, value: unknown): string {
    const unit = /\n([ \t]+)/u.exec(text)?.[1] ?? '';
    const margin = /[ \t]*/u.exec(text.slice(text.lastIndexOf('\n', at) + 1))?.[0] ?? '';

    return exactJsonText(value, unit).replaceAll('\n', `\n${margin}`);
}

/** The key after the last one, spaced as that one is; alone in an object that held none. */
function appended(text: string, tree: Node, [key, value]: readonly [string, unknown]): string {
    const [name, held] = tree.children?.at(-1)?.children ?? [];

    if (name === undefined || held === undefined) {
        const alone = `${JSON.stringify(key)}:${laidOut(text, tree.offset, value)}`;

        return spliced(text, [tree.offset + 1, endOf(tree) - 1], alone);
    }

    const colon = text.slice(endOf(name), held.offset);
    const before = /\s*$/u.exec(text.slice(0, name.offset))?.[0] ?? '';
    const gap = before === '' && colon.endsWith(' ') ? ' ' : before;
    const said = `${JSON.stringify(key)}${colon}${laidOut(text, name.offset, value)}`;

    return spliced(text, [endOf(held), endOf(held)], `,${gap}${said}`);
}

/** The text without the key at `at`, and without the comma that went with it. */
function without(text: string, tree: Node, at: number): string {
    const properties = tree.children ?? [];
    const [previous, held, next] = [properties[at - 1], properties[at], properties[at + 1]];

    if (held !== undefined && next !== undefined) {
        return spliced(text, [held.offset, next.offset], '');
    }

    if (held !== undefined && previous !== undefined) {
        return spliced(text, [endOf(previous), endOf(held)], '');
    }

    return spliced(text, [tree.offset + 1, endOf(tree) - 1], '');
}
