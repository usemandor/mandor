import type { Element, ElementContent, Root, RootContent } from 'hast';
import { describe, expect, it } from 'vitest';

import { rehypeDocAnchors } from '../src/lib/rehype-doc-anchors.js';

function heading(text: string, className?: string[]): Element {
    return {
        children: [{ type: 'text', value: text }],
        properties: className === undefined ? {} : { className, id: 'footnote-label' },
        tagName: 'h2',
        type: 'element',
    };
}

function idOf(node: ElementContent | RootContent | undefined): unknown {
    return node?.type === 'element' ? node.properties.id : undefined;
}

describe('the anchors of the headings of a page', () => {
    it('numbers the titles that repeat, past a title that already took a number', () => {
        const quoted: Element = {
            children: [heading('Uso')],
            properties: {},
            tagName: 'blockquote',
            type: 'element',
        };
        const tree: Root = {
            children: [heading('Uso'), heading('Uso 1'), quoted, heading('Uso')],
            type: 'root',
        };

        rehypeDocAnchors()(tree);

        const anchored = [tree.children[0], tree.children[1], quoted.children[0], tree.children[3]];

        expect(anchored.map(idOf)).toEqual(
            ['uso', 'uso-1', 'uso-2', 'uso-3'].map((anchor) => `user-content-${anchor}`),
        );
    });

    it('leaves the hidden heading over the footnotes its own id', () => {
        const hidden = heading('Footnotes', ['sr-only']);

        rehypeDocAnchors()({ children: [hidden], type: 'root' });

        expect(hidden.properties.id).toBe('footnote-label');
    });
});
