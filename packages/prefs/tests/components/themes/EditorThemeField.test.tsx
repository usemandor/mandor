import { MessagesProvider } from '@mandor/i18n';
import type { ThemeId } from '@mandor/schema';
import { EDITOR_THEMES, editorThemeOf, TooltipProvider } from '@mandor/ui';
import { byPart } from '@mandor/ui/testing';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EditorThemeField } from '../../../src/components/themes/EditorThemeField.js';
import { PreferencesProvider } from '../../../src/preferences-context.js';
import { PREFERENCE_STORAGE_KEY } from '../../../src/preferences-storage.js';

const DARK_DEFAULT = editorThemeOf('dark', 'dark-plus');
const GITHUB = editorThemeOf('dark', 'github-dark-default');
const ONE_DARK = editorThemeOf('dark', 'one-dark-pro');

function renderField(theme: ThemeId) {
    return render(
        <MessagesProvider preferences={{}}>
            <PreferencesProvider>
                <TooltipProvider>
                    <EditorThemeField theme={theme} />
                </TooltipProvider>
            </PreferencesProvider>
        </MessagesProvider>,
    );
}

function stored(): unknown {
    return JSON.parse(window.localStorage.getItem(PREFERENCE_STORAGE_KEY) ?? '{}');
}

/** The color the sample wears on the word that declares, which tells which theme it shows. */
function sampled(): string | undefined {
    const spans = [...byPart('code-sample').querySelectorAll<HTMLElement>('[data-ink]')];

    return spans.find((span) => span.textContent === 'const ')?.style.getPropertyValue('--ink');
}

function open(): HTMLElement {
    fireEvent.click(screen.getByRole('button', { name: /Code editor/ }));

    return screen.getByRole('searchbox', { name: 'Search themes' });
}

function write(field: HTMLElement, value: string): void {
    field.textContent = value;
    fireEvent.input(field);
}

function names(): (string | null)[] {
    return screen.queryAllByRole('option').map((option) => option.textContent);
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

/** `EditorThemePicker` opens `EditorThemeList`; both are tried through the field that holds them. */
describe('the theme of the code editor under a theme of the window', () => {
    it('is not offered under high contrast, which brings its own', () => {
        const { container } = renderField('dark-contrast');

        expect(container).toBeEmptyDOMElement();
    });

    it('offers the themes of its tone, the default first and held', () => {
        renderField('dark');

        expect(screen.getByRole('button', { name: 'Code editor Default' })).toBeVisible();
        open();

        expect(names()).toHaveLength(EDITOR_THEMES.dark.length);
        expect(names().slice(0, 3)).toEqual(['Default', 'GitHub Dark', 'One Dark Pro']);
        expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Default');
    });

    it('tries a theme in the sample while walked over and gives it up on leaving', () => {
        renderField('dark');

        const search = open();

        fireEvent.keyDown(search, { key: 'ArrowDown' });

        expect(sampled()).toBe(GITHUB.storage);

        fireEvent.pointerMove(screen.getByRole('option', { name: 'One Dark Pro' }));

        expect(sampled()).toBe(ONE_DARK.storage);

        fireEvent.keyDown(search, { key: 'Escape' });

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(sampled()).toBe(DARK_DEFAULT.storage);
        expect(stored()).toEqual({});
    });

    it('keeps the theme chosen, by key or by click, for its tone', () => {
        renderField('dark');

        const search = open();

        fireEvent.keyDown(search, { key: 'ArrowDown' });
        fireEvent.keyDown(search, { key: 'Enter' });

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(sampled()).toBe(GITHUB.storage);
        expect(stored()).toEqual({ 'appearance.editorThemeDark': 'github-dark-default' });

        open();
        fireEvent.click(screen.getByRole('option', { name: 'Dracula' }));

        expect(stored()).toEqual({ 'appearance.editorThemeDark': 'dracula' });
        expect(screen.getByRole('button', { name: 'Code editor Dracula' })).toBeVisible();
    });

    it('narrows the list by name and says when nothing is called that way', () => {
        renderField('light');

        const search = open();

        write(search, 'github');

        expect(names()).toEqual(['GitHub Light']);
        expect(sampled()).toBe(editorThemeOf('light', 'github-light-default').storage);

        write(search, 'zzz');

        expect(names()).toEqual([]);
        expect(screen.getByText('No theme matches')).toBeVisible();
    });
});
