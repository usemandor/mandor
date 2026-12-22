import type { Nodes, Parents } from 'mdast';
import { z } from 'zod';

/** A stretch of the text, by the offsets of its two ends. */
type Span = { start: number; end: number };

/** A stretch and what takes its place. Edits are cut into the text: what nobody edits stays as written. */
export type Edit = Span & { text: string };

const POINT = z.object({ offset: z.number() });
const POSITION = z.object({ start: POINT, end: POINT });

/** Where a node is in the text it was read from. */
export function spanOf(node: Nodes): Span {
    const { start, end } = POSITION.parse(node.position);

    return { start: start.offset, end: end.offset };
}

/** Where the words of a node are, without the marks around them; its very end when it has none. */
export function wordsSpanOf(node: Parents): Span {
    const { end } = spanOf(node);
    const first = node.children.at(0);
    const last = node.children.at(-1);

    return first === undefined || last === undefined
        ? { start: end, end }
        : { start: spanOf(first).start, end: spanOf(last).end };
}

/** The edit that takes a node out. */
export function removed(node: Nodes): Edit {
    return { ...spanOf(node), text: '' };
}

/** The text with its edits made. One inside a stretch another already replaced has nothing left to edit. */
export function edited(text: string, edits: readonly Edit[]): string {
    const pieces: string[] = [];
    let at = 0;

    for (const edit of edits.toSorted((one, other) => one.start - other.start)) {
        if (edit.start < at) {
            continue;
        }

        pieces.push(text.slice(at, edit.start), edit.text);
        at = edit.end;
    }

    return [...pieces, text.slice(at)].join('');
}
