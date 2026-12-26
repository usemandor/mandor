const COMMENT = /<!--[^-]*(?:-(?!->)[^-]*)*-->/.source;
const INSTRUCTION = /<\?[^?]*(?:\?(?!>)[^?]*)*\?>/.source;
const QUOTED = /"[^"]*"|'[^']*'/.source;

/*
 * The rules that hold others are written as a run of plain characters and then, over and over,
 * one thing that is not plain and another run: no stretch can be split two ways, so a text that
 * fits none fails at once instead of trying every split.
 */
const SUBSET = `\\[[^\\]"'<]*(?:(?:${COMMENT}|${INSTRUCTION}|${QUOTED}|<(?!!--|\\?))[^\\]"'<]*)*\\]`;
const DOCTYPE = `<!DOCTYPE[^["'>]*(?:(?:${QUOTED}|${SUBSET})[^["'>]*)*>`;
const TAG = `<(?![!?])[^"'<>]*(?:(?:${QUOTED})[^"'<>]*)*>`;

/**
 * One piece of a well-formed XML text: a comment, a data section, an instruction, the document
 * type with its own subset, a tag, or the text between two of them.
 */
const PIECE = new RegExp(
    [COMMENT, /<!\[CDATA\[[\s\S]*?\]\]>/.source, INSTRUCTION, DOCTYPE, TAG, /[^<]+/.source].join(
        '|',
    ),
    'g',
);

/** What XML counts as space; anything else between two tags is part of the data. */
const SPACE = /^[ \t\r\n]*$/;

/**
 * Past this many elements one inside another the text is left as it came: each level is a level
 * of recursion here, and pads every line under it.
 */
const DEEPEST = 256;

/** The attribute by which a document says the space of an element is its own. */
const PRESERVE = /\sxml:space\s*=\s*(?:"preserve"|'preserve')/;

/** An element, or the document that holds the root; its offsets cover it from tag to tag. */
type XmlElement = {
    open: string;
    close: string;
    from: number;
    to: number;
    children: XmlNode[];
    /** It holds data of its own, so no space inside it can be moved. */
    asWritten: boolean;
};

/** An element, or a piece that stands alone on its line. */
type XmlNode = XmlElement | string;

function elementAt(open: string, from: number): XmlElement {
    return { open, close: '', from, to: from, children: [], asWritten: PRESERVE.test(open) };
}

/** Puts one piece where it belongs, opening or closing an element of the stack. */
function read(stack: XmlElement[], piece: string, from: number): void {
    const element = stack.at(-1);

    // The document itself is never closed, so only a text that does not parse runs out of them.
    if (element === undefined) {
        return;
    }

    if (piece.startsWith('</')) {
        element.close = piece;
        element.to = from + piece.length;
        stack.pop();

        return;
    }

    if (piece.startsWith('<![')) {
        element.asWritten = true;

        return;
    }

    if (!piece.startsWith('<')) {
        element.asWritten ||= !SPACE.test(piece);

        return;
    }

    if (piece.startsWith('<!') || piece.startsWith('<?') || piece.endsWith('/>')) {
        element.children.push(piece);

        return;
    }

    const child = elementAt(piece, from);

    element.children.push(child);
    stack.push(child);
}

/**
 * The lines of one node. An element that holds only other nodes steps them in; any other, one
 * with text, mixed or empty, is copied from the source exactly as it was written.
 */
function laidOut(node: XmlNode, depth: number, unit: string, source: string): string {
    const pad = unit.repeat(depth);

    if (typeof node === 'string') {
        return pad + node;
    }

    if (node.asWritten || node.children.length === 0) {
        return pad + source.slice(node.from, node.to);
    }

    const inner = node.children.map((child) => laidOut(child, depth + 1, unit, source));

    return [pad + node.open, ...inner, pad + node.close].join('\n');
}

/** The pieces put where they belong, or nothing when they nest past the ceiling. */
function treeOf(pieces: readonly RegExpExecArray[]): XmlElement | null {
    const document = elementAt('', 0);
    const stack = [document];

    for (const match of pieces) {
        read(stack, match[0], match.index);

        if (stack.length > DEEPEST) {
            return null;
        }
    }

    return document;
}

/**
 * A well-formed XML text level by level, moving only the space between tags: what an element
 * holds as data is never touched. `unit` is what one level steps in by. A text with a stretch no
 * piece reads, or nested too deep, comes back as it was: laying it out would lose some of it.
 */
export function xmlLayout(source: string, unit: string): string {
    const pieces = [...source.matchAll(PIECE)];
    const covered = pieces.reduce((length, match) => length + match[0].length, 0);
    const document = covered === source.length ? treeOf(pieces) : null;

    if (document === null) {
        return source;
    }

    return document.children.map((node) => laidOut(node, 0, unit, source)).join('\n');
}
