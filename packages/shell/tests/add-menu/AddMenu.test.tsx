import { MessagesProvider } from '@mandor/i18n';
import { TooltipProvider } from '@mandor/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddFolderItem, AddMenu } from '../../src/index.js';

afterEach(() => {
    cleanup();
});

/** A line of a list: what it holds must not count as a press of the line. */
function draw(press: () => void, makeFolder: () => void): void {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ul>
                    <li onClick={press}>
                        <AddMenu tabIndex={-1}>
                            <AddFolderItem onSelect={makeFolder} />
                        </AddMenu>
                    </li>
                </ul>
            </TooltipProvider>
        </MessagesProvider>,
    );
}

describe('the add of a folder row (AddMenu, AddFolderItem)', () => {
    it('keeps the press to itself, and takes the tab order it is given', () => {
        const press = vi.fn();

        draw(press, vi.fn());

        const button = screen.getByRole('button', { name: 'Add' });

        fireEvent.click(button);

        expect(press).not.toHaveBeenCalled();
        expect(button).toHaveAttribute('tabindex', '-1');
    });

    it('ends its menu with a folder, ruled off from what stands before', async () => {
        const makeFolder = vi.fn();

        draw(vi.fn(), makeFolder);
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Add' }), {
            button: 0,
            ctrlKey: false,
        });

        const line = await screen.findByRole('menuitem', { name: 'Folder' });

        expect(screen.getByRole('separator')).toBeInTheDocument();
        fireEvent.click(line);
        expect(makeFolder).toHaveBeenCalledTimes(1);
    });
});
