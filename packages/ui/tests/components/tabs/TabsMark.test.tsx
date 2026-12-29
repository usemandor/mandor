import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { TabsMark } from '../../../src/components/tabs/TabsMark.js';

function partOf(props: Parameters<typeof TabsMark>[0]): string | undefined {
    const { container } = render(<TabsMark {...props} />);

    return container.querySelector<HTMLElement>('[data-part="tabs-mark"] > span')?.dataset['part'];
}

afterEach(() => {
    cleanup();
});

describe('the dot of a section', () => {
    it('is the quiet one for content, and none at all for an empty section', () => {
        expect(partOf({ filled: true })).toBe('tabs-filled');
        expect(partOf({ filled: false })).toBeUndefined();
    });

    it('lets unsent work win over content, and something wrong over both', () => {
        expect(partOf({ dirty: true, filled: true })).toBe('tabs-dirty');
        expect(partOf({ broken: true, dirty: true, filled: true })).toBe('tabs-broken');
    });
});
