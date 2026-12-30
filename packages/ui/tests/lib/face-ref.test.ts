import { describe, expect, it } from 'vitest';

import { faceRef } from '../../src/lib/face-ref.js';

describe('a font handed to an element', () => {
    it('is set on the node as --face, quoted', () => {
        const element = document.createElement('span');

        faceRef('Comic Sans MS')(element);

        expect(element.style.getPropertyValue('--face')).toBe('"Comic Sans MS"');
    });

    it('does nothing without a node', () => {
        expect(() => {
            faceRef('Arial')(null);
        }).not.toThrow();
    });
});
