import type { KeyboardEvent } from 'react';
import { describe, expect, it } from 'vitest';

import { isComposing } from '../../src/lib/is-composing.js';

describe('a key of an input method at work', () => {
    it('is told on a key of the document', () => {
        expect(isComposing(new window.KeyboardEvent('keydown', { isComposing: true }))).toBe(true);
        expect(isComposing(new window.KeyboardEvent('keydown'))).toBe(false);
    });

    it('is told on a key React hands over', () => {
        const event = { nativeEvent: { isComposing: true } } as KeyboardEvent;

        expect(isComposing(event)).toBe(true);
    });
});
