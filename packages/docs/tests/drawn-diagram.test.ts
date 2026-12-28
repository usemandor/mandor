import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { drawDiagram } from '../src/lib/draw-diagram.js';

const KINDS = {
    flowchart: 'flowchart LR\n  A[Client] -->|asks| B{In stock?}\n  B --> C[(Store)]',
    sequence: 'sequenceDiagram\n  Client->>Server: POST /orders\n  Server-->>Client: 201',
    entities: 'erDiagram\n  ORDER ||--o{ LINE : has\n  ORDER { string id PK }',
    states: 'stateDiagram-v2\n  [*] --> New\n  New --> Paid: pay',
    classes: 'classDiagram\n  Order <|-- WebOrder\n  Order : +String id',
    pie: 'pie title Orders\n  "Paid" : 60\n  "New" : 40',
};

const PAPER = '#fdfcfb';

beforeEach(() => {
    // jsdom has no canvas to measure words on: without one Mermaid measures by its own tables.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    document.documentElement.style.setProperty('--markdown-canvas', PAPER);
});

afterEach(() => {
    document.documentElement.style.removeProperty('--markdown-canvas');
});

/**
 * `drawDiagram` with the library itself. The picture has no page around it: a colour it leaves in
 * a variable, or in the style its root loses, is a box painted black.
 */
describe('what the library draws', () => {
    it.each(Object.entries(KINDS))('carries its own colours: %s', async (_kind, source) => {
        const drawing = await drawDiagram(source);
        const svg = drawing.kind === 'drawn' ? decodeURIComponent(drawing.src) : drawing.message;

        expect(svg).toMatch(/^data:image\/svg\+xml/u);
        expect(svg).toContain(PAPER);
        expect(svg).not.toContain('var(');
    });
});
