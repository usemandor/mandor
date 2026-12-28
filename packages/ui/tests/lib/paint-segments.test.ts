import { describe, expect, it } from 'vitest';

import { paintSegments, tokenAt, type InputSegment } from '../../src/lib/paint-segments.js';

function painted(segments: readonly InputSegment[]): HTMLDivElement {
    const node = document.createElement('div');

    paintSegments(node, segments);

    return node;
}

describe('painting the segments of a field', () => {
    it('appends one text node per plain segment', () => {
        const node = painted([{ text: 'wss://' }, { text: '/socket' }]);

        expect(node.childNodes.length).toBe(2);
        expect(node.textContent).toBe('wss:///socket');
        expect(node.querySelectorAll('span')).toHaveLength(0);
    });

    it('paints a toned segment as a token span marked with its tone', () => {
        const node = painted([{ text: '{{host}}', tone: 'resolved' }]);
        const token = node.querySelector('span');

        expect(token?.dataset['part']).toBe('variable-token');
        expect(token?.dataset['tone']).toBe('resolved');
        expect(token?.textContent).toBe('{{host}}');
    });

    it('names a token after the variable it carries', () => {
        const node = painted([{ text: '{{host}}', tone: 'missing', name: 'host' }]);

        expect(node.querySelector('span')?.dataset['variable']).toBe('host');
    });

    it('leaves a token without a name unnamed', () => {
        const node = painted([{ text: 'wss://', tone: 'open' }]);

        expect(node.querySelector('span')?.dataset['variable']).toBeUndefined();
    });

    it('paints the title a segment carries onto its token', () => {
        const node = painted([{ text: '{{host}}', tone: 'resolved', title: 'Local' }]);

        expect(node.querySelector('span')?.title).toBe('Local');
    });

    it('keeps the text of every segment in the order the field holds it', () => {
        const node = painted([
            { text: 'wss://' },
            { text: '{{host}}', tone: 'resolved', name: 'host' },
            { text: '/socket' },
        ]);

        expect(node.textContent).toBe('wss://{{host}}/socket');
    });

    it('replaces what the node held, so a repaint never doubles the text', () => {
        const node = painted([{ text: 'first' }]);

        paintSegments(node, [{ text: 'second' }]);

        expect(node.textContent).toBe('second');
    });

    /** A field with no text stays childless: the placeholder paints on `:empty`. */
    it('appends nothing for a segment that carries no text', () => {
        const node = painted([{ text: '' }]);

        expect(node.childNodes.length).toBe(0);
    });

    /** The history of what was typed lives in the nodes: replacing them leaves Ctrl+Z with nothing. */
    it('leaves the nodes that already read as the segments say', () => {
        const node = painted([{ text: 'wss://' }, { text: '{{host}}', tone: 'resolved' }]);
        const [text, token] = node.childNodes;

        paintSegments(node, [{ text: 'wss://' }, { text: '{{host}}', tone: 'resolved' }]);

        expect(node.childNodes[0]).toBe(text);
        expect(node.childNodes[1]).toBe(token);

        paintSegments(node, [{ text: 'wss://' }, { text: '{{host}}', tone: 'missing' }]);

        expect(node.querySelector('span')?.dataset['tone']).toBe('missing');
    });
});

describe('painting a path param', () => {
    it('names its token after the param, and reaches the caret inside or beside it', () => {
        const node = painted([{ text: '/a/' }, { text: ':id', tone: 'resolved', param: 'id' }]);
        const token = node.querySelector('span');

        expect(token?.dataset['pathParam']).toBe('id');
        expect(token?.dataset['variable']).toBeUndefined();
        expect(tokenAt(node, 4)).toBe(token);
        expect(tokenAt(node, 6)).toBe(token);
        expect(tokenAt(node, 2)).toBeUndefined();
    });
});
