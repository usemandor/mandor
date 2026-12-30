import { allByPart } from '@mandor/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExampleDiffSettled } from '../../../../../../src/renderer/features/requests/components/examples/ExampleDiffSettled.js';
import { AppProviders } from '../../../../support/app-providers.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the Differences tab once nothing differs (ExampleDiffSettled)', () => {
    it('says nothing differs and asks to send again for new changes', () => {
        render(<ExampleDiffSettled />, { wrapper: AppProviders });

        expect(screen.getByRole('heading', { name: 'No differences' })).toBeVisible();
        expect(screen.getByText('Send again to look for new changes.')).toBeVisible();
    });

    it('names the key that sends, and has no button of its own', () => {
        render(<ExampleDiffSettled />, { wrapper: AppProviders });

        expect(allByPart('empty-hint').map((hint) => hint.textContent)).toEqual(['SendCtrlEnter']);
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('names the key with Cmd where the keyboard has one', () => {
        vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Macintosh');

        render(<ExampleDiffSettled />, { wrapper: AppProviders });

        expect(screen.getByText('\u2318Enter')).toBeVisible();
    });
});
