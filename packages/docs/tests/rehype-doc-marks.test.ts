import type { Element, ElementContent, Root } from 'hast';
import { describe, expect, it } from 'vitest';

import { rehypeDocMarks } from '../src/lib/rehype-doc-marks.js';

function element(tagName: string, children: ElementContent[] = [], properties = {}): Element {
    return { children, properties, tagName, type: 'element' };
}

function text(value: string): ElementContent {
    return { type: 'text', value };
}

function marked(...children: ElementContent[]): Root {
    const tree: Root = { children, type: 'root' };

    rehypeDocMarks()(tree);

    return tree;
}

function first(tree: Root): Element {
    const [node] = tree.children;

    if (node?.type !== 'element') {
        throw new Error('The tree lost its first element.');
    }

    return node;
}

describe('the alerts of a doc', () => {
    it('takes the mark off the first line and puts its kind on the quote', () => {
        const quote = first(
            marked(element('blockquote', [element('p', [text('[!WARNING]\nCaduca pronto.')])])),
        );

        expect(quote.properties['dataAlert']).toBe('warning');
        expect(quote.children).toEqual([element('p', [text('Caduca pronto.')])]);
    });

    /** `> [!NOTE]` on a line of its own leaves a paragraph of nothing, which would be a gap. */
    it('drops the paragraph that held nothing but the mark', () => {
        const quote = first(
            marked(
                element('blockquote', [
                    text('\n'),
                    element('p', [text('[!TIP]')]),
                    element('p', [text('Usa el entorno local.')]),
                ]),
            ),
        );

        expect(quote.properties['dataAlert']).toBe('tip');
        expect(quote.children).toEqual([text('\n'), element('p', [text('Usa el entorno local.')])]);
    });

    it('leaves a quote alone when its first line is not one of the five marks', () => {
        const quote = first(marked(element('blockquote', [element('p', [text('[!TODAY] Hoy.')])])));

        expect(quote.properties['dataAlert']).toBeUndefined();
        expect(quote.children).toEqual([element('p', [text('[!TODAY] Hoy.')])]);
    });

    it('leaves alone a quote that opens with anything but text, or holds no paragraph', () => {
        const strong = element('blockquote', [
            element('p', [element('strong', [text('[!NOTE]')])]),
        ]);
        const bare = element('blockquote', [text('suelto')]);

        marked(strong, bare);

        expect(strong.properties['dataAlert']).toBeUndefined();
        expect(bare.properties['dataAlert']).toBeUndefined();
    });
});

/** An item of a list as the parser leaves it: with the line of the text it was read from. */
function item(line: number, ...children: ElementContent[]): Element {
    const point = { column: 1, line };

    return { ...element('li', children), position: { end: point, start: point } };
}

describe('the tasks of a doc', () => {
    /** Ticking a box on the page ticks the box of the line its item was read from. */
    it('marks each box with the line of its item, tight or with gaps', () => {
        const box = (): Element => element('input', [], { type: 'checkbox' });
        const one = box();
        const two = box();
        const loose = box();
        const field = element('input', [], { type: 'text' });

        marked(
            element('ul', [item(3, one), item(5, element('p', [two]))]),
            item(8, field),
            element('ul', [element('li', [loose])]),
        );

        expect(one.properties['dataTask']).toBe(3);
        expect(two.properties['dataTask']).toBe(5);
        expect(field.properties['dataTask']).toBeUndefined();
        expect(loose.properties['dataTask']).toBeUndefined();
    });
});
