import { RESOURCE_URI_SCHEME } from '@mandor/schema';
import type { Definition, Nodes, Parents, Root } from 'mdast';

import { definitionRemovals } from './definition-removals.js';
import { type Edit, removed, spanOf, wordsSpanOf } from './markdown-edits.js';
import { nodesFrom, ofType } from './markdown-tree.js';

/**
 * What makes the links of a text its own, wherever it is put. Its references are written where
 * they are used, so two texts that call different links by one name do not take each other's.
 *
 * What points at something of Mandor keeps its words and loses its address: nobody outside the
 * app can follow it, and it names the origin and things that may have been left out on purpose.
 */
export function linkEdits(root: Root, text: string): Edit[] {
    const nodes = nodesFrom(root);

    return [
        ...ofType(nodes, 'link')
            .filter(({ url }) => isOfMandor(url))
            .flatMap((link) => unlinked(link, text)),
        ...ofType(nodes, 'image')
            .filter(({ url }) => isOfMandor(url))
            .map((image) => ({ ...spanOf(image), text: wordsOfPicture(image) })),
        ...definitionRemovals(root),
        ...firstOfEachName(ofType(nodes, 'definition')).flatMap((definition) =>
            writtenInPlace(definition, nodes, text),
        ),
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

/** Joined and not read: a picture nobody described has no words, and says so with a null. */
function wordsOfPicture({ alt }: { alt?: string | null | undefined }): string {
    return [alt].join('').replace(/[\\[\]]/gu, '\\$&');
}

/** The definitions the references answer to: of two with one name, Markdown reads the first. */
function firstOfEachName(definitions: readonly Definition[]): Definition[] {
    return [...new Map(definitions.toReversed().map((each) => [each.identifier, each])).values()];
}

/** What a definition says, written in each reference to it. */
function writtenInPlace(definition: Definition, nodes: readonly Nodes[], text: string): Edit[] {
    const { identifier, url } = definition;
    const ofMandor = isOfMandor(url);
    const target = `](${targetOf(definition)})`;

    return [
        ...ofType(nodes, 'linkReference')
            .filter((reference) => reference.identifier === identifier)
            .flatMap((reference) =>
                ofMandor
                    ? unlinked(reference, text)
                    : [{ ...spanOf(reference), start: wordsSpanOf(reference).end, text: target }],
            ),
        ...ofType(nodes, 'imageReference')
            .filter((reference) => reference.identifier === identifier)
            .map((reference) => {
                const words = wordsOfPicture(reference);

                return { ...spanOf(reference), text: ofMandor ? words : `![${words}${target}` };
            }),
    ];
}

/** The address of a definition and its title, as a link in the text says them. */
function targetOf({ url, title }: Definition): string {
    const address = `<${url.replace(/[\\<>]/gu, encodeURIComponent)}>`;

    return typeof title === 'string' ? `${address} "${title.replace(/["\\]/gu, '\\$&')}"` : address;
}
