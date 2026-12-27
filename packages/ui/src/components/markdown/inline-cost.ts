/** The marks the inline parser pairs up: emphasis, strikethrough and the brackets of a link. */
const MARKS = /[*_~[\]]/g;

/** A line with nothing but quote marks: it ends the block above it. */
const ENDS_BLOCK = /^[ \t>]*$/;

/** A list item or a heading: its marks pair with none above it. */
const OPENS_BLOCK = /^[ \t>]*(?:[-+*]|\d{1,9}[.)]|#{1,6})[ \t]/;

/** The rule under the head of a table: from it on, each row pairs its marks alone. */
const TABLE_RULE = /^[ \t>]*\|?(?:[ \t]*:?-+:?[ \t]*\|)+/;

/** A fence that opens code, behind quote and list marks. A backtick one names no backtick. */
const OPENS_FENCE = /^ {0,3}(?:(?:>|[-+*]|\d{1,9}[.)]) {0,3})*(`{3,}(?=[^`]*$)|~{3,})/;

/** A fence that may close one: alone on its line, as deep as its list item put it. */
const CLOSES_FENCE = /^[ \t>]*(`{3,}|~{3,})$/;

const QUOTED = /^ {0,3}>/;

type Scan = {
    /** The squares of the marks of the blocks already closed. */
    closed: number;
    /** The marks of the block being read. */
    marks: number;
    /** The fence whose code is being read, and whether it opened inside a quote. */
    fence: { run: string; quoted: boolean } | null;
    table: boolean;
};

/**
 * What the inline pass of the parser costs on a text. It pairs the marks of one block among
 * themselves and looks back over them for each, so a block costs the square of its marks and the
 * text the sum of its blocks. Code between fences is never paired, so it costs nothing.
 */
export function inlineCost(text: string): number {
    const scan: Scan = { closed: 0, marks: 0, fence: null, table: false };

    for (const line of text.split('\n')) {
        readLine(scan, line.trimEnd());
    }

    closeBlock(scan);

    return scan.closed;
}

function readLine(scan: Scan, line: string): void {
    if (readAsCode(scan, line)) {
        return;
    }

    if (ENDS_BLOCK.test(line)) {
        scan.table = false;
        closeBlock(scan);

        return;
    }

    if (OPENS_BLOCK.test(line) || (scan.table && line.includes('|'))) {
        closeBlock(scan);
    }

    scan.table ||= TABLE_RULE.test(line);
    scan.marks += line.match(MARKS)?.length ?? 0;
}

/** Whether the line belongs to a fence of code, opening or closing it as it says. */
function readAsCode(scan: Scan, line: string): boolean {
    const { fence } = scan;

    // A fence opened in a quote ends with the quote, closed or not.
    if (fence !== null && (!fence.quoted || QUOTED.test(line))) {
        scan.fence = CLOSES_FENCE.exec(line)?.[1]?.startsWith(fence.run) === true ? null : fence;

        return true;
    }

    const run = OPENS_FENCE.exec(line)?.[1];

    scan.fence = run === undefined ? null : { run, quoted: QUOTED.test(line) };

    if (scan.fence !== null) {
        closeBlock(scan);
    }

    return scan.fence !== null;
}

function closeBlock(scan: Scan): void {
    scan.closed += scan.marks ** 2;
    scan.marks = 0;
}
