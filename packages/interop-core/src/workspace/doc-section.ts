import type { Heading, Nodes, Root } from 'mdast';

import { footnoteEdits } from '../markdown/footnote-edits.js';
import { lowered } from '../markdown/heading-edits.js';
import { linkEdits } from '../markdown/link-edits.js';
import { edited, removed, wordsSpanOf } from '../markdown/markdown-edits.js';
import { childrenOf, markdownTreeOf, nodesFrom, ofType } from '../markdown/markdown-tree.js';
import { nameAsMarkdown } from '../markdown/name-as-markdown.js';
import type { WorkspaceDoc } from './workspace-data.js';

/** What a heading may be made of and still say nothing but its words. */
const ONLY_WORDS: ReadonlySet<Nodes['type']> = new Set([
    'break',
    'delete',
    'emphasis',
    'heading',
    'inlineCode',
    'strong',
    'text',
]);

/**
 * One doc of the workspace as a section of a longer text: its title, and below it what it says.
 * A title the doc repeats at its top is said once, and its headings go one level down when any
 * of them would stand beside the title. Its links and its footnotes are made its own; `place` is
 * the one it has among the docs, and tells its footnotes from the others'.
 */
export function docSectionOf(
    { title, body }: Pick<WorkspaceDoc, 'title' | 'body'>,
    place: number,
): string {
    const name = onOneLine(title);
    const heading = `# ${nameAsMarkdown(name)}`;
    const below = bodyUnder(name, body, String(place));

    return below === '' ? heading : `${heading}\n\n${below}`;
}

function bodyUnder(title: string, text: string, owner: string): string {
    const root = markdownTreeOf(text);
    const repeated = titleRepeatedIn(root, title, text);
    const headings = ofType(nodesFrom(root), 'heading').filter((each) => !repeated.includes(each));
    const lowers = headings.some(({ depth }) => depth === 1);

    return edited(text, [
        ...repeated.map(removed),
        ...(lowers ? headings.flatMap((heading) => lowered(heading, text)) : []),
        ...linkEdits(root, text),
        ...footnoteEdits(root, owner),
    ]).trim();
}

/**
 * The heading that opens the doc when it says its title again and no more: a link is more. The
 * title may be the words it reads as, or the text it is written with.
 */
function titleRepeatedIn({ children }: Root, title: string, text: string): Nodes[] {
    return ofType(children.slice(0, 1), 'heading').filter(
        (heading) =>
            heading.depth === 1 &&
            nodesFrom(heading).every(({ type }) => ONLY_WORDS.has(type)) &&
            [wordsOf(heading), writtenIn(heading, text)].map(onOneLine).includes(title),
    );
}

function writtenIn(heading: Heading, text: string): string {
    const { start, end } = wordsSpanOf(heading);

    return text.slice(start, end);
}

/** What a node reads as, without its format. */
function wordsOf(node: Nodes): string {
    if (node.type === 'break') {
        return ' ';
    }

    return 'value' in node ? node.value : childrenOf(node).map(wordsOf).join('');
}

function onOneLine(text: string): string {
    return text.replace(/\s+/gu, ' ').trim();
}
