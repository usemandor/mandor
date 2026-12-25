import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCutText } from '../src/hooks/useCutText.js';

function Name() {
    const { cut, ref } = useCutText();

    return (
        <span data-cut={cut} ref={ref}>
            Producción
        </span>
    );
}

function measure(scroll: number): string | null {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scroll);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    render(<Name />);

    return screen.getByText('Producción').getAttribute('data-cut');
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('whether a box cuts its text', () => {
    it('says so when the text is wider than the box', () => {
        expect(measure(160)).toBe('true');
    });

    it('says not when the text fits', () => {
        expect(measure(100)).toBe('false');
    });
});
