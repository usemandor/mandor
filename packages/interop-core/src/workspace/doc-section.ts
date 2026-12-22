import { RESOURCE_URI_SCHEME } from '@mandor/schema';
import type { Definition, Heading, Nodes, Parents } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { z } from 'zod';

import type { WorkspaceDoc } from './workspace-data.js';

/** A stretch of the text, by the offsets of its two ends. */
type Span = { start: number; end: number };

/** A stretch and what takes its place. Edits are cut into the text: what nobody edits stays as written. */
type Edit = Span & { text: string };

const POINT = z.object({ offset: z.number() });
const POSITION = z.object({ start: POINT, end: POINT });

const DEEPEST_HEADING = 6;

/** What a title would lose if it were read as Markdown: it is a name, not text with a format. */
const SAID_AS_FORMAT = /[\\`*[\]<]/gu;

/**
 * One doc of the workspace as a section of a longer text: its title, and below it what it says.
 * A title the doc repeats at its top is said once, its headings go one level down when any of
 * them would stand beside the title, and its references are written where they are used, so two
 * docs that call different links by one name do not take each other's.
 *
 * A link to something of Mandor keeps its words and loses its address: nobody outside the app
 * can follow it, and it names the origin and things that may have been left out on purpose.
 */
export function docSectionOf({ title, body }: Pick<WorkspaceDoc, 'title' | 'body'>): string {
    const name = title.replace(/\s+/gu, ' ').trim();
    const heading = `# ${name.replace(SAID_AS_FORMAT, '\\$&')}`;
    const below = bodyUnder(name, body);

    return below === '' ? heading : `${heading}\n\n${below}`;
}

function bodyUnder(title: string, text: string): string {
    const { children } = fromMarkdown(text);
    const nodes = children.flatMap(nodesFrom);
    const repeated = ofType(children.slice(0, 1), 'heading').filter(
        (heading) => heading.depth === 1 && wordsOf(heading, text) === title,
    );
    const headings = ofType(nodes, 'heading').filter((heading) => !repeated.includes(heading));
    const lowers = headings.some(({ depth }) => depth === 1);

    return edited(text, [
        ...repeated.map(removed),
        ...(lowers ? headings.flatMap((heading) => lowered(heading, text)) : []),
        ...ofType(nodes, 'link')
            .filter(({ url }) => isOfMandor(url))
            .flatMap((link) => unlinked(link, text)),
        ...definitionsOf(nodes).map(removed),
        ...firstOfEachName(definitionsOf(nodes)).flatMap((definition) =>
            writtenInPlace(definition, nodes, text),
        ),
    ]).trim();
}

function nodesFrom(node: Nodes): Nodes[] {
    return [node, ...('children' in node ? node.children.flatMap(nodesFrom) : [])];
}

function ofType<Type extends Nodes['type']>(
    nodes: readonly Nodes[],
    type: Type,
): Extract<Nodes, { type: Type }>[] {
    return nodes.filter((node): node is Extract<Nodes, { type: Type }> => node.type === type);
}

function spanOf(node: Nodes): Span {
    const { start, end } = POSITION.parse(node.position);

    return { start: start.offset, end: end.offset };
}

/** Where the words of a node are, without the marks around them; its very end when it has none. */
function wordsSpanOf(node: Parents): Span {
    const { end } = spanOf(node);
    const first = node.children.at(0);
    const last = node.children.at(-1);

    return first === undefined || last === undefined
        ? { start: end, end }
        : { start: spanOf(first).start, end: spanOf(last).end };
}

function wordsOf(node: Parents, text: string): string {
    const { start, end } = wordsSpanOf(node);

    return text.slice(start, end);
}

function removed(node: Nodes): Edit {
    return { ...spanOf(node), text: '' };
}

/** A heading one level down. One underlined with `=` or `-` becomes one with `#`: only two levels have a line. */
function lowered(heading: Heading, text: string): Edit[] {
    const { start, end } = spanOf(heading);

    if (heading.depth === DEEPEST_HEADING) {
        return [];
    }

    if (text[start] === '#') {
        return [{ start, end: start, text: '#' }];
    }

    return [
        { start, end: start, text: `${'#'.repeat(heading.depth + 1)} ` },
        { start: wordsSpanOf(heading).end, end, text: '' },
    ];
}

function isOfMandor(url: string): boolean {
    return url.toLowerCase().startsWith(RESOURCE_URI_SCHEME);
}

/** A link left in its words; one that is only its address (`<mandor://…>`) has none, and goes. */
function unlinked(node: Parents, text: string): Edit[] {
    const { start, end } = spanOf(node);
    const words = wordsSpanOf(node);

    if (text[start] === '<') {
        return [removed(node)];
    }

    return [
        { start, end: words.start, text: '' },
        { start: words.end, end, text: '' },
    ];
}

/** The definitions of the text. `[^1]: note` is a footnote for the viewer of Mandor, and stays as written. */
function definitionsOf(nodes: readonly Nodes[]): Definition[] {
    return ofType(nodes, 'definition').filter(({ identifier }) => !identifier.startsWith('^'));
}

/** The definitions the references answer to: of two with one name, Markdown reads the first. */
function firstOfEachName(definitions: readonly Definition[]): Definition[] {
    return [...new Map(definitions.toReversed().map((each) => [each.identifier, each])).values()];
}

/** What a definition says, written in each reference to it. */
function writtenInPlace(definition: Definition, nodes: readonly Nodes[], text: string): Edit[] {
    const { identifier, url } = definition;
    const target = `](${targetOf(definition)})`;

    return [
        ...ofType(nodes, 'linkReference')
            .filter((reference) => reference.identifier === identifier)
            .flatMap((reference) =>
                isOfMandor(url)
                    ? unlinked(reference, text)
                    : [{ ...spanOf(reference), start: wordsSpanOf(reference).end, text: target }],
            ),
        ...ofType(nodes, 'imageReference')
            .filter((reference) => reference.identifier === identifier)
            .map((reference) => ({
                ...spanOf(reference),
                // Joined and not read: a picture nobody described has no words, and says so with a null.
                text: `![${[reference.alt].join('').replace(/[\\[\]]/gu, '\\$&')}${target}`,
            })),
    ];
}

/** The address of a definition and its title, as a link in the text says them. */
function targetOf({ url, title }: Definition): string {
    const address = `<${url.replace(/[\\<>]/gu, encodeURIComponent)}>`;

    return typeof title === 'string' ? `${address} "${title.replace(/["\\]/gu, '\\$&')}"` : address;
}

function edited(text: string, edits: readonly Edit[]): string {
    const pieces: string[] = [];
    let at = 0;

    for (const edit of edits.toSorted((one, other) => one.start - other.start)) {
        pieces.push(text.slice(at, edit.start), edit.text);
        at = Math.max(at, edit.end);
    }

    return [...pieces, text.slice(at)].join('');
}
