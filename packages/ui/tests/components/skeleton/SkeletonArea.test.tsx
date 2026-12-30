import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SkeletonArea } from '../../../src/components/skeleton/SkeletonArea.js';
import { Skeleton } from '../../../src/components/skeleton/Skeleton.js';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('a place whose contents are on their way (SkeletonArea, Skeleton)', () => {
    it('says it is being read at once, and draws the shape only when it is waited for', () => {
        render(
            <SkeletonArea label="Reading">
                <Skeleton className="h-3 w-24" />
            </SkeletonArea>,
        );
        const area = screen.getByRole('status', { name: 'Reading' });

        expect(area).toBeEmptyDOMElement();
        act(() => {
            vi.advanceTimersByTime(200);
        });

        expect(area.querySelector('[data-part="skeleton"]')).toHaveAttribute('aria-hidden', 'true');
    });
});
