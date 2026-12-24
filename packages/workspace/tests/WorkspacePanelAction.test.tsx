import { MessagesProvider } from '@mandor/i18n';
import { MenuItem, TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceRowMenu } from '../src/components/menu/WorkspaceRowMenu.js';
import { WorkspacePanelAction } from '../src/index.js';

/** The menu of one row, with whatever the app wrote beside it in the tree. */
function page(active: boolean, declared: boolean) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <Declared declared={declared} />
                <WorkspaceRowMenu
                    active={active}
                    onDelete={vi.fn()}
                    onOpen={vi.fn()}
                    onRename={vi.fn()}
                />
            </TooltipProvider>
        </MessagesProvider>
    );
}

/**
 * The registry outlives a file, and the place of an id is where it first arrived, ever: the ids
 * here are ones no other file declares, so the order is the one this test sets.
 */
function Declared({ declared }: { declared: boolean }) {
    if (!declared) {
        return null;
    }

    return (
        <>
            <WorkspacePanelAction id="arrives-first">
                <MenuItem onSelect={vi.fn()}>Sign</MenuItem>
            </WorkspacePanelAction>
            <WorkspacePanelAction id="arrives-second">
                <MenuItem onSelect={vi.fn()}>Send away</MenuItem>
            </WorkspacePanelAction>
        </>
    );
}

function lines(): (string | null)[] {
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Workspace options' }), {
        button: 0,
        ctrlKey: false,
        pointerType: 'mouse',
    });

    return screen.getAllByRole('menuitem').map((line) => line.textContent);
}

afterEach(() => {
    cleanup();
});

describe('a line of the menu of the open workspace, declared in the tree', () => {
    it('stands first in the menu of the open row, in the order it arrived', () => {
        render(page(true, true));

        expect(lines()).toEqual(['Sign', 'Send away', 'Rename', 'Delete']);
        expect(screen.getAllByRole('separator')).toHaveLength(2);
    });

    it('is not offered on a workspace that is not open', () => {
        render(page(false, true));

        expect(lines()).toEqual(['Open', 'Rename', 'Delete']);
    });

    it('leaves with its declaration', () => {
        const view = render(page(true, true));

        view.rerender(page(true, false));

        expect(lines()).toEqual(['Rename', 'Delete']);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
    });
});
