import type { Nodes, Root } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFootnoteFromMarkdown } from 'mdast-util-gfm-footnote';
import { gfmFootnote } from 'micromark-extension-gfm-footnote';

/**
 * The text as Markdown reads it, footnotes included: the viewer of Mandor draws them, and read
 * without them their notes are taken for paragraphs, links or blocks of code.
 */
export function markdownTreeOf(text: string): Root {
    return fromMarkdown(text, {
        extensions: [gfmFootnote()],
        mdastExtensions: [gfmFootnoteFromMarkdown()],
    });
}

/** What a node holds. One that holds nothing, a text or a picture, holds an empty list. */
export function childrenOf(node: Nodes): readonly Nodes[] {
    return 'children' in node ? node.children : [];
}

/** The node and all under it, in the order they are written. */
export function nodesFrom(node: Nodes): Nodes[] {
    return [node, ...childrenOf(node).flatMap(nodesFrom)];
}

/** The nodes of one type. */
export function ofType<Type extends Nodes['type']>(
    nodes: readonly Nodes[],
    type: Type,
): Extract<Nodes, { type: Type }>[] {
    return nodes.filter((node): node is Extract<Nodes, { type: Type }> => node.type === type);
}
