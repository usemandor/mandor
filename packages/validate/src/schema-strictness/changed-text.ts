import {
    findNodeAtLocation,
    format,
    parseTree,
    type Edit,
    type FormattingOptions,
    type JSONPath,
    type Node,
} from 'jsonc-parser';

/** One value set at a key of an object of the text, or taken out of it when undefined. */
export type Change = { path: JSONPath; value: unknown };

/** The keys one object gains, as written, and the ones it loses, by their place in it. */
type Touched = { added: string[]; removed: Set<number> };

type Edits = { replaced: Edit[]; objects: Map<Node, Touched> };

const LINE_END = /[\r\n]/u;

function touchedOf(edits: Edits, object: Node): Touched {
    const held = edits.objects.get(object) ?? { added: [], removed: new Set<number>() };

    edits.objects.set(object, held);

    return held;
}

/** A key the object holds: out of it, or under another value. */
function changeHeld(edits: Edits, object: Node, held: Node, value: unknown): void {
    const { offset, length, parent = held } = held;

    if (value === undefined) {
        touchedOf(edits, object).removed.add(object.children?.indexOf(parent) ?? 0);

        return;
    }

    edits.replaced.push({ offset, length, content: JSON.stringify(value) });
}

function gather(edits: Edits, tree: Node, { path, value }: Change): void {
    const object = findNodeAtLocation(tree, path.slice(0, -1));
    const key = path.at(-1);

    if (object?.type !== 'object' || typeof key !== 'string') {
        return;
    }

    const held = findNodeAtLocation(object, [key]);

    if (held !== undefined) {
        changeHeld(edits, object, held, value);

        return;
    }

    if (value !== undefined) {
        touchedOf(edits, object).added.push(`${JSON.stringify(key)}: ${JSON.stringify(value)}`);
    }
}

function endOf(node: Node | undefined): number {
    return node === undefined ? 0 : node.offset + node.length;
}

/** Keys side by side leave as one span, with the comma that held them to what stays. */
function removalsOf(object: Node, removed: Set<number>): Edit[] {
    const keys = object.children ?? [];
    const sorted = [...removed].sort((a, b) => a - b);
    const firsts = sorted.filter((index) => !removed.has(index - 1));
    const lasts = sorted.filter((index) => !removed.has(index + 1));

    return firsts.map((first, run) => {
        const last = lasts[run] ?? first;
        const next = keys[last + 1];
        const from = first > 0 ? endOf(keys[first - 1]) : object.offset + 1;
        const to = first === 0 && next !== undefined ? next.offset : endOf(keys[last]);

        return { offset: from, length: to - from, content: '' };
    });
}

/** New keys go after the last one the object has, in the order they were asked for. */
function additionOf(object: Node, added: string[]): Edit[] {
    const last = object.children?.at(-1);

    if (added.length === 0) {
        return [];
    }

    return [
        {
            offset: last === undefined ? object.offset + 1 : endOf(last),
            length: 0,
            content: `${last === undefined ? '' : ','}${added.join(',')}`,
        },
    ];
}

/** What is inside a value another change replaces goes with it. */
function outside(replaced: readonly Edit[], edit: Edit): boolean {
    return !replaced.some(
        (value) =>
            edit.offset > value.offset && edit.offset + edit.length < value.offset + value.length,
    );
}

function editsOf(text: string, changes: readonly Change[]): Edit[] {
    const tree = parseTree(text);
    const edits: Edits = { replaced: [], objects: new Map() };

    if (tree === undefined) {
        return [];
    }

    for (const change of changes) {
        gather(edits, tree, change);
    }

    const all = [...edits.objects].flatMap(([object, { added, removed }]) => [
        ...removalsOf(object, removed),
        ...additionOf(object, added),
    ]);

    return [...edits.replaced, ...all]
        .filter((edit) => outside(edits.replaced, edit))
        .sort((a, b) => a.offset - b.offset);
}

/** The text with edits applied in one pass; they come in order and never overlap. */
function applied(text: string, edits: readonly Edit[]): string {
    const pieces: string[] = [];
    let kept = 0;

    for (const edit of edits) {
        pieces.push(text.slice(kept, edit.offset), edit.content);
        kept = edit.offset + edit.length;
    }

    pieces.push(text.slice(kept));

    return pieces.join('');
}

type Span = { from: number; to: number; whole: boolean };

/**
 * What an edit leaves to lay out: whole lines where something came or went, only the value
 * where one took the place of another.
 */
function spanOf(text: string, edit: Edit, at: number): Span {
    const whole = edit.length === 0 || edit.content.length === 0;
    let from = at;
    let to = at + edit.content.length;

    while (whole && from > 0 && !LINE_END.test(text.charAt(from - 1))) {
        from -= 1;
    }

    while (whole && to < text.length && !LINE_END.test(text.charAt(to))) {
        to += 1;
    }

    return { from, to, whole };
}

/** The span joined to those before it that it meets: what is laid out is never laid out twice. */
function join(spans: Span[], span: Span): void {
    let joined = span;
    let held = spans.at(-1);

    while (held !== undefined && joined.from <= held.to) {
        joined = {
            from: Math.min(held.from, joined.from),
            to: Math.max(held.to, joined.to),
            whole: held.whole || joined.whole,
        };
        spans.pop();
        held = spans.at(-1);
    }

    spans.push(joined);
}

function spansOf(text: string, edits: readonly Edit[]): Span[] {
    const spans: Span[] = [];
    let moved = 0;

    for (const edit of edits) {
        const at = edit.offset + moved;
        const held = spans.at(-1);

        moved += edit.content.length - edit.length;

        // Lines already taken whole: a text in one line would be walked once for every edit.
        if (held?.whole !== true || at + edit.content.length > held.to) {
            join(spans, spanOf(text, edit, at));
        }
    }

    return spans;
}

/**
 * The text with every change made, comments and every other key kept, laid out where it was
 * touched. The text is read once and written once: one change at a time, each reading it all
 * again, took seconds on a schema of some hundred objects. The keys of one object are added or
 * taken out in one call, never both.
 */
export function changedText(
    text: string,
    changes: readonly Change[],
    formattingOptions: FormattingOptions,
): string {
    const edits = editsOf(text, changes);
    const next = applied(text, edits);
    const options = { ...formattingOptions, keepLines: false };
    const layout = spansOf(next, edits).flatMap(({ from, to }) =>
        format(next, { offset: from, length: to - from }, options),
    );

    return applied(next, layout);
}
