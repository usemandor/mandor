import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FoldAllButton } from '../../../src/components/sidebar/FoldAllButton.js';
import { shellStore } from '../../../src/shell-store.js';

function mount(onFold: () => void): HTMLElement {
    render(
        <TooltipProvider>
            <FoldAllButton label="Collapse notes" onFold={onFold} />
        </TooltipProvider>,
    );

    return screen.getByRole('button', { name: 'Collapse notes' });
}

beforeEach(() => {
    shellStore.getState().reset();
});

afterEach(() => {
    cleanup();
});

describe('the button that closes every folder of a section', () => {
    it('closes them while a workspace is open', () => {
        const fold = vi.fn();

        shellStore.setState({ activeWorkspaceId: 'events' });
        fireEvent.click(mount(fold));

        expect(fold).toHaveBeenCalledOnce();
    });

    it('waits for a workspace', () => {
        expect(mount(vi.fn())).toBeDisabled();
    });
});
