import { MessagesProvider } from '@mandor/i18n';
import { PREFERENCE_DEFINITIONS } from '@mandor/schema';
import { SettingRow, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FontPicker } from '../../../src/components/font/FontPicker.js';

afterEach(() => {
    cleanup();
    delete window.queryLocalFonts;
});

function installed(families: readonly string[]): void {
    window.queryLocalFonts = () => Promise.resolve(families.map((family) => ({ family })));
}

function renderPicker(value: string, key = 'appearance.fontFamily') {
    const definition = PREFERENCE_DEFINITIONS.find((candidate) => candidate.key === key);
    const onValueChange = vi.fn();

    if (definition === undefined) {
        throw new Error(`the preference ${key} is gone`);
    }

    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <SettingRow label="Application font">
                    <FontPicker
                        definition={definition}
                        label="Application font"
                        onValueChange={onValueChange}
                        value={value}
                    />
                </SettingRow>
            </TooltipProvider>
        </MessagesProvider>,
    );

    return onValueChange;
}

function open(): Promise<void> {
    return act(() => {
        fireEvent.click(screen.getByRole('button', { name: /^Application font/ }));

        return Promise.resolve();
    });
}

function write(field: HTMLElement, value: string): void {
    field.textContent = value;
    fireEvent.input(field);
}

function optionNames(): string[] {
    return screen.getAllByRole('option').map((option) => option.textContent);
}

describe('the list of fonts of a setting', () => {
    it("shows what is held: the product's own, or the name as stored", () => {
        renderPicker('');

        expect(screen.getByRole('button')).toHaveTextContent("Mandor's font");

        cleanup();
        renderPicker('Fira Code, Consolas');

        expect(screen.getByRole('button')).toHaveTextContent('Fira Code, Consolas');
    });

    it('lists the installed families, each in its own letters, and applies the one taken', async () => {
        installed(['Arial', 'Verdana', 'Wingdings']);

        const onValueChange = renderPicker('Verdana');

        await open();

        expect(optionNames()).toEqual(["Mandor's font", 'Arial', 'Verdana', 'Wingdings']);
        expect(screen.getByRole('option', { name: 'Verdana' })).toHaveAttribute(
            'aria-selected',
            'true',
        );
        expect(document.querySelectorAll('[data-face]')).toHaveLength(2);

        fireEvent.click(screen.getByRole('option', { name: 'Arial' }));

        expect(onValueChange).toHaveBeenCalledWith('appearance.fontFamily', 'Arial');
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('is walked from the search with the arrows, over the titles of its groups', async () => {
        installed(['Consolas', 'Arial']);

        const onValueChange = renderPicker('', 'editor.fontFamily');

        await open();
        await act(async () => {
            await new Promise((resume) => setTimeout(resume, 0));
        });

        const search = screen.getByRole('searchbox', { name: 'Search fonts' });

        expect(search).toHaveFocus();
        expect(screen.getByText('Fixed width')).toBeVisible();

        fireEvent.keyDown(search, { key: 'ArrowDown' });
        fireEvent.keyDown(search, { key: 'Enter' });

        expect(onValueChange).toHaveBeenCalledWith('editor.fontFamily', 'Arial');
    });

    it('narrows by what is written and says when nothing is called so', async () => {
        installed(['Arial', 'Verdana']);
        renderPicker('');
        await open();

        const search = screen.getByRole('searchbox', { name: 'Search fonts' });

        write(search, 'verd');

        expect(optionNames()).toEqual(['Verdana']);

        write(search, 'zzz');

        expect(screen.queryAllByRole('option')).toEqual([]);
        expect(screen.getByText('No font matches')).toBeVisible();
    });

    it("offers the product's font and the one held when the machine cannot be asked", async () => {
        renderPicker('Fira Code');
        await open();

        expect(optionNames()).toEqual(["Mandor's font", 'Fira Code']);
    });
});
