/** What a look-up answers of the spellings it holds. */
export type Reach = {
    /** Where the longest spelling starting at `from` in the text ends, or -1 when none does. */
    longest: (text: string, from: number) => number;
    /** The spellings themselves while they are few: the engine looks for each one faster. */
    few: readonly string[] | undefined;
};

/**
 * Up to how many spellings the engine finds sooner one by one than the index reading the text
 * place by place, whatever the length of the text: they cost the same at about a hundred.
 */
export const FEW_SPELLINGS = 64;

/**
 * The spellings to hide, filed by how they start: looking a text up costs the same however many
 * are held, and taking one more in redoes nothing of the ones already there.
 */
export type SpellingIndex = {
    add: (spelling: string) => void;
    /** How many spellings it holds. */
    readonly size: number;
    /** A look-up of the spellings held now: what is added afterwards is not seen by it. */
    reach: () => Reach;
};

/** `since` is the turn the spelling ending here came in, or none ends here. */
type Node = { edges: Map<number, Edge>; since: number };

/** A stretch shared by every spelling that goes this way, at least one unit long. */
type Edge = { label: string; to: Node };

function createNode(): Node {
    return { edges: new Map(), since: Number.POSITIVE_INFINITY };
}

export function createSpellingIndex(): SpellingIndex {
    const root = createNode();
    const first: string[] = [];
    let size = 0;

    return {
        add: (spelling) => {
            const end = endOf(root, spelling);

            if (end.since === Number.POSITIVE_INFINITY) {
                end.since = size;
                size += 1;

                if (size <= FEW_SPELLINGS) {
                    first.push(spelling);
                }
            }
        },
        get size() {
            return size;
        },
        reach: () => {
            const held = size;

            return {
                longest: (text, from) => longestFrom(root, { text, from, held }),
                few: held <= FEW_SPELLINGS ? [...first] : undefined,
            };
        },
    };
}

/** The node where `spelling` ends, made on the way if it was not there. */
function endOf(root: Node, spelling: string): Node {
    let node = root;
    let from = 0;

    while (from < spelling.length) {
        const edge = edgeFor(node, spelling, from);

        node = edge.to;
        from += edge.label.length;
    }

    return node;
}

/** The edge `spelling` goes on by from `node`, made or split so that it goes along all of it. */
function edgeFor(node: Node, spelling: string, from: number): Edge {
    const first = spelling.charCodeAt(from);
    const edge = node.edges.get(first);

    if (edge === undefined) {
        const leaf = { label: spelling.slice(from), to: createNode() };

        node.edges.set(first, leaf);

        return leaf;
    }

    const shared = sharedLength(edge.label, spelling, from);

    if (shared < edge.label.length) {
        split(edge, shared);
    }

    return edge;
}

function sharedLength(label: string, spelling: string, from: number): number {
    let shared = 1;

    while (shared < label.length && label[shared] === spelling[from + shared]) {
        shared += 1;
    }

    return shared;
}

function split(edge: Edge, at: number): void {
    const middle = createNode();

    middle.edges.set(edge.label.charCodeAt(at), { label: edge.label.slice(at), to: edge.to });
    edge.label = edge.label.slice(0, at);
    edge.to = middle;
}

type LookUp = { text: string; from: number; held: number };

function longestFrom(root: Node, { text, from, held }: LookUp): number {
    let edge = root.edges.get(text.charCodeAt(from));
    let to = from;
    let longest = -1;

    while (edge !== undefined && text.startsWith(edge.label, to)) {
        to += edge.label.length;

        if (edge.to.since < held) {
            longest = to;
        }

        edge = edge.to.edges.get(text.charCodeAt(to));
    }

    return longest;
}
