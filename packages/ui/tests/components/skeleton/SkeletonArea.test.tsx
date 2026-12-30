import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SkeletonArea } from '../../../src/components/skeleton/SkeletonArea.js';
import { TextSkeleton } from '../../../src/components/skeleton/TextSkeleton.js';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('a place whose contents are on their way (SkeletonArea, TextSkeleton, Skeleton)', () => {
    it('says it is being read at once, and draws the shape only when it is waited for', () => {
        render(
            <SkeletonArea label="Reading">
                <TextSkeleton />
            </SkeletonArea>,
        );
        const area = screen.getByRole('status', { name: 'Reading' });

        expect(area).toBeEmptyDOMElement();
        act(() => {
            vi.advanceTimersByTime(200);
        });

        expect(area.querySelector('[data-part="text-skeleton"]')).toHaveAttribute(
            'aria-hidden',
            'true',
        );
        expect(area.querySelectorAll('[data-part="skeleton"]')).toHaveLength(5);
    });
});
