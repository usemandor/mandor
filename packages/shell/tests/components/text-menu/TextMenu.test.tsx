import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import {
    CodeEditor,
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@mandor/ui';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bridge } from '../../../src/bridge.js';
import { TextMenu } from '../../../src/components/text-menu/TextMenu.js';

function draw({ children }: PropsWithChildren) {
    return render(
        <MessagesProvider preferences={{ language: 'en' }}>
            {children}
            <TextMenu />
        </MessagesProvider>,
    );
}

function lines(): string[] {
    return screen.getAllByRole('menuitem').map((line) => line.textContent);
}

function rightClick(element: Element): void {
    fireEvent.contextMenu(element, { button: 2 });
}

function sent() {
    return vi.spyOn(bridge.window, 'textCommand').mockResolvedValue(success({}));
}

afterEach(() => {
    cleanup();
    Reflect.deleteProperty(Range.prototype, 'getClientRects');
    vi.restoreAllMocks();
});

describe('the menu at the pointer of a text', () => {
    it('offers the clipboard and select all over a field, each with its keys', async () => {
        draw({ children: <input aria-label="Name" /> });
        rightClick(screen.getByRole('textbox', { name: 'Name' }));
        await screen.findByRole('menu');

        expect(lines()).toEqual(['CutCtrl+X', 'CopyCtrl+C', 'PasteCtrl+V', 'Select allCtrl+A']);
        expect(screen.getByRole('separator')).toBeInTheDocument();
    });

    it('has main run the command, once the focus is back on the field', async () => {
        const command = sent();

        draw({ children: <input aria-label="Name" /> });
        const field = screen.getByRole('textbox', { name: 'Name' });

        command.mockImplementation(() => {
            expect(document.activeElement).toBe(field);

            return Promise.resolve(success({}));
        });
        rightClick(field);
        fireEvent.click(await screen.findByRole('menuitem', { name: /Paste/ }));

        await waitFor(() => {
            expect(command).toHaveBeenCalledWith({ command: 'paste' });
        });
    });

    it('closes without leaving the field and without running anything', async () => {
        const command = sent();
        const onBlur = vi.fn();

        draw({ children: <input aria-label="Name" onBlur={onBlur} /> });
        const field = screen.getByRole('textbox', { name: 'Name' });

        rightClick(field);
        fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape' });

        await waitFor(() => {
            expect(screen.queryByRole('menu')).toBeNull();
        });
        await waitFor(() => {
            expect(document.activeElement).toBe(field);
        });
        expect(onBlur).not.toHaveBeenCalled();
        expect(command).not.toHaveBeenCalled();
    });

    it('takes a field over the menu of the row that holds it, and leaves the rest to the row', async () => {
        draw({
            children: (
                <ContextMenu>
                    <ContextMenuTrigger>
                        <div>
                            row
                            <input aria-label="Name" />
                        </div>
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                        <ContextMenuItem onSelect={() => undefined}>Delete</ContextMenuItem>
                    </ContextMenuContent>
                </ContextMenu>
            ),
        });

        rightClick(screen.getByRole('textbox', { name: 'Name' }));
        await screen.findByRole('menu');

        expect(lines()).not.toContain('Delete');

        cleanup();
    });

    it('lets the menu of a surface with no field be', async () => {
        draw({
            children: (
                <ContextMenu>
                    <ContextMenuTrigger>
                        <div>row</div>
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                        <ContextMenuItem onSelect={() => undefined}>Delete</ContextMenuItem>
                    </ContextMenuContent>
                </ContextMenu>
            ),
        });
        window.getSelection()?.selectAllChildren(screen.getByText('row'));

        rightClick(screen.getByText('row'));
        await screen.findByRole('menu');

        expect(lines()).toEqual(['Delete']);
    });

    it('only copies the text selected outside a field', async () => {
        const command = sent();

        // jsdom lays nothing out, so the range is told where it was drawn.
        Object.defineProperty(Range.prototype, 'getClientRects', {
            configurable: true,
            value: () => [{ left: -1, right: 1, top: -1, bottom: 1 }],
        });
        draw({ children: <p>read me</p> });
        window.getSelection()?.selectAllChildren(screen.getByText('read me'));
        rightClick(screen.getByText('read me'));
        await screen.findByRole('menu');

        expect(lines()).toEqual(['CopyCtrl+C']);
        expect(screen.queryByRole('separator')).toBeNull();

        fireEvent.click(screen.getByRole('menuitem', { name: /Copy/ }));

        await waitFor(() => {
            expect(command).toHaveBeenCalledWith({ command: 'copy' });
        });
    });

    /** The input of an editor holds a few lines of the text: selecting is the editor's to do. */
    it('selects the whole text of an editor itself, and offers no writing where it is read', async () => {
        const command = sent();

        draw({
            children: (
                <CodeEditor
                    labels={{ editor: 'Body' }}
                    language="jsonc"
                    modelKey="body"
                    options={{ readOnly: true }}
                    value="{}"
                />
            ),
        });
        rightClick(await screen.findByRole('textbox', { name: 'Body' }));
        await screen.findByRole('menu');

        expect(lines()).toEqual(['CopyCtrl+C', 'Select allCtrl+A']);

        fireEvent.click(screen.getByRole('menuitem', { name: /Select all/ }));

        await waitFor(() => {
            expect(screen.queryByRole('menu')).toBeNull();
        });
        expect(command).not.toHaveBeenCalled();
    });
});
