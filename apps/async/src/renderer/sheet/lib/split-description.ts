/** Past this a paragraph runs over the two lines the head shows. */
const LEAD_ROOM = 140;

/** The tags whose block of raw HTML cuts a paragraph short, as CommonMark lists them. */
const HTML_TAGS = [
    'address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details',
    'dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head',
    'header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p',
    'param|search|section|summary|table|tbody|td|tfoot|th|thead|title',
    'tr|track|ul',
].join('|');

/** Lines that open a block even in the middle of a paragraph, which ends there. */
const CUTS = [
    // A heading.
    /^ {0,3}#{1,6}(?:[ \t]|$)/,
    // A rule.
    /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/,
    // A quote.
    /^ {0,3}>/,
    // A list: in the middle of a paragraph it needs its text, and a numbered one starts at one.
    /^ {0,3}(?:[-+*]|1[.)])[ \t]+\S/,
    // A fence.
    /^ {0,3}(?:`{3,}[^`]*$|~{3,})/,
    // Raw HTML: code and styles by their opening tag, the rest by either one.
    /^ {0,3}<(?:pre|script|style|textarea)(?:[ \t>]|$)/i,
    new RegExp(`^ {0,3}<(?:/?(?:${HTML_TAGS})(?:[ \\t>]|/>|$)|!--|\\?|![a-z[])`, 'i'),
];

/** The address of a link written apart from its text: nothing is painted for it. */
const ADDRESS = /^ {0,3}\[(?!\^)[^\]]+\]:\s/;

/** What else, as the first line of a description, is no paragraph of text. */
const OPENS = [
    // Any list, empty or numbered from anywhere.
    /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/,
    // Indented code.
    /^(?: {4}| {0,3}\t)/,
    // An image.
    /^ {0,3}!\[/,
    // A tag alone on its line.
    /^ {0,3}<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>[ \t]*$/i,
    ADDRESS,
];

/** Heads of a table under a paragraph that, read apart from it, are no table: a list, code, a bar. */
const LOST_APART = /^(?: {0,3}(?:(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)|\|[ \t]*$|\t)| {4})/;

/** The line that makes a heading of the paragraph above it. */
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;

/** The line under the head of a table: cells of dashes, told from a rule by a bar or a colon. */
const DELIMITER = /^ {0,3}(?=.*[|:])\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

export type SplitDescription = {
    /** The first paragraph; empty when the description opens with something else. */
    lead: string;
    /** What its own part shows: what follows the lead, or all of it when the lead is cut off. */
    rest: string;
};

export function splitDescription(markdown: string): SplitDescription {
    const text = trimmedOf(markdown.replaceAll('\r\n', '\n'));
    const lines = text.split('\n');

    if (opensApart(lines)) {
        return { lead: '', rest: paintedOf(lines) };
    }

    const end = lines.findIndex((_, index) => index > 0 && endsBefore(lines, index));
    const at = end === -1 ? lines.length : end;

    if (isTiedAt(lines, at)) {
        return { lead: '', rest: text };
    }

    const lead = lines.slice(0, at).join('\n');
    const after = lines.slice(at);
    // Read apart from the rest, a link of the lead still needs its address.
    const addresses = after.filter((line) => ADDRESS.test(line));
    // The text of a footnote goes under the whole description, so that one is read whole too.
    const isCut = lead.length > LEAD_ROOM || lead.includes('[^');

    return {
        lead: [lead, ...addresses].join('\n\n'),
        rest: isCut ? text : paintedOf(after),
    };
}

function cellsOf(line: string): number {
    return line
        .trim()
        .replace(/^\||(?<!\\)\|$/g, '')
        .split(/(?<!\\)\|/).length;
}

/** A table starts where a line has as many cells as the delimiter under it. */
function startsTable(lines: readonly string[], index: number): boolean {
    const under = lines[index + 1] ?? '';

    return DELIMITER.test(under) && cellsOf(under) === cellsOf(lines[index] ?? '');
}

function cuts(line: string): boolean {
    return CUTS.some((cut) => cut.test(line));
}

/** Whether the paragraph above the line at `index` is over there. */
function endsBefore(lines: readonly string[], index: number): boolean {
    const line = lines[index] ?? '';
    const isOver = line.trim() === '' || SETEXT.test(line);

    return isOver || cuts(line) || startsTable(lines, index);
}

/** Whether the paragraph cannot be told apart from what follows it at `index`. */
function isTiedAt(lines: readonly string[], index: number): boolean {
    const line = lines[index] ?? '';
    const isLost = LOST_APART.test(line) && !cuts(line) && startsTable(lines, index);

    // Or it was a heading all along.
    return isLost || SETEXT.test(line);
}

/** Whether the first thing the description says is something else than a paragraph. */
function opensApart(lines: readonly string[]): boolean {
    const [first = ''] = lines;

    return [...CUTS, ...OPENS].some((opening) => opening.test(first)) || startsTable(lines, 0);
}

/** The text of these lines, and none when all they hold is the addresses of links. */
function paintedOf(lines: readonly string[]): string {
    const isPainted = lines.some((line) => line.trim() !== '' && !ADDRESS.test(line));

    return isPainted ? trimmedOf(lines.join('\n')) : '';
}

/** Without the blank lines around it: the indentation of the first line is what makes it code. */
function trimmedOf(text: string): string {
    return text.replace(/^(\s*\n)+/, '').trimEnd();
}
