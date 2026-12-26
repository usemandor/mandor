/** Past this a paragraph runs over the two lines the head shows. */
const LEAD_ROOM = 140;

/**
 * A line that opens a block other than a paragraph, and so also cuts a paragraph short: heading,
 * list, quote, fence, table, raw HTML, image, rule or indented code.
 */
const BLOCK = /^(#{1,6}(\s|$)|[-*+]\s|\d+[.)]\s|>|```|~~~|\||<|!\[| {4}|\t|([-*_] *){3,}$)/;

/** The line under a heading or a table head, which makes the one above part of it. */
const UNDER = /^(=+|-+|\|? *:?-+:? *\|[-:| ]*)\s*$/;

/** The address of a link written apart from its text: nothing is painted for it. */
const ADDRESS = /^ {0,3}\[(?!\^)[^\]]+\]:\s/;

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

    const end = lines.findIndex((line) => line.trim() === '' || BLOCK.test(line));
    const at = end === -1 ? lines.length : end;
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

/** Whether the first thing the description says is something else than a paragraph. */
function opensApart([first = '', second = '']: readonly string[]): boolean {
    return [BLOCK, ADDRESS].some((opening) => opening.test(first)) || UNDER.test(second);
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
