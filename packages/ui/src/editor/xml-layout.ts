/**
 * One piece of a well-formed XML text: a comment, a data section, an instruction, the document
 * type with its own subset, a tag, or the text between two of them.
 */
const PIECE = new RegExp(
    [
        /<!--[\s\S]*?-->/,
        /<!\[CDATA\[[\s\S]*?\]\]>/,
        /<\?[\s\S]*?\?>/,
        /<!DOCTYPE(?:"[^"]*"|'[^']*'|\[(?:<!--[\s\S]*?-->|"[^"]*"|'[^']*'|[^\]"'<]+|<)*\]|[^["'>]+)*>/,
        /<(?:"[^"]*"|'[^']*'|[^"'<>]+)*>/,
        /[^<]+/,
    ]
        .map((rule) => rule.source)
        .join('|'),
    'g',
);

/** What XML counts as space; anything else between two tags is part of the data. */
const SPACE = /^[ \t\r\n]*$/;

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

/**
 * A well-formed XML text level by level, moving only the space between tags: what an element
 * holds as data is never touched. `unit` is what one level steps in by.
 */
export function xmlLayout(source: string, unit: string): string {
    const document = elementAt('', 0);
    const stack = [document];

    for (const match of source.matchAll(PIECE)) {
        read(stack, match[0], match.index);
    }

    return document.children.map((node) => laidOut(node, 0, unit, source)).join('\n');
}
