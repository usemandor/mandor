/** Past this a paragraph runs over the two lines the head shows. */
const LEAD_ROOM = 140;

/**
 * A line that opens a block other than a paragraph, and so also cuts a paragraph short: heading,
 * list, quote, fence, table, raw HTML, image, rule or indented code.
 */
const BLOCK = /^(#{1,6}(\s|$)|[-*+]\s|\d+[.)]\s|>|```|~~~|\||<|!\[| {4}|\t|([-*_] *){3,}$)/;

/** The line under a heading or a table head, which makes the one above part of it. */
const UNDER = /^(=+|-+|\|? *:?-+:? *\|[-:| ]*)\s*$/;

export type SplitDescription = {
    /** The first paragraph; empty when the description opens with something else. */
    lead: string;
    /** What its own part shows: what follows the lead, or all of it when the lead is cut off. */
    rest: string;
};

export function splitDescription(markdown: string): SplitDescription {
    // The indentation of the first line is what makes it code, so only blank lines leave the top.
    const text = markdown
        .replaceAll('\r\n', '\n')
        .replace(/^(\s*\n)+/, '')
        .trimEnd();
    const lines = text.split('\n');

    if (text === '' || BLOCK.test(lines[0] ?? '') || UNDER.test(lines[1] ?? '')) {
        return { lead: '', rest: text };
    }

    const end = lines.findIndex((line) => line.trim() === '' || BLOCK.test(line));
    const at = end === -1 ? lines.length : end;
    const lead = lines.slice(0, at).join('\n');
    const after = lines.slice(at).join('\n').trim();

    return { lead, rest: lead.length > LEAD_ROOM ? text : after };
}
