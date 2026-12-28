import { editor, Uri } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { constructionOptions } from '../../../src/editor/monaco/construction-options.js';
import '../../../src/editor/monaco/monaco-setup.js';
import type { EditorLanguage } from '../../../src/editor/editor-language.js';
import type { EditorSuggestion } from '../../../src/editor/editor-suggestion.js';
import { suggestModel } from '../../../src/editor/monaco/editor-suggestions.js';

let counter = 0;

/** An editor holding the text, with the caret at its end, over a document of the language. */
function editorOf(text: string, language: EditorLanguage = 'graphql') {
    counter += 1;

    const host = document.body.appendChild(document.createElement('div'));
    const uri = Uri.parse(`inmemory://mandor/s-${String(counter)}`);
    const model = editor.createModel(text, language, uri);
    const shown = editor.create(host, {
        ...constructionOptions({ ariaLabel: 'Editor', language, options: {} }),
        automaticLayout: false,
        model,
    });

    shown.setPosition(model.getPositionAt(text.length));
    shown.focus();

    return { host, model, shown };
}

async function askSuggestions(shown: editor.IStandaloneCodeEditor): Promise<void> {
    await shown.getAction('editor.action.triggerSuggest')?.run();
}

function rowsOf(host: HTMLElement): string[] {
    return [...host.querySelectorAll('.suggest-widget .monaco-list-row')].map(
        (row) => row.textContent,
    );
}

const USER: EditorSuggestion = { insertText: 'userName', kind: 'field', label: 'userName' };

afterEach(() => {
    editor.getEditors().forEach((shown) => {
        shown.getContainerDomNode().remove();
        shown.dispose();
    });
    editor.getModels().forEach((model) => {
        model.dispose();
    });
});

describe('the suggestions a caller gives an editor', () => {
    it('are the ones the widget lists, asked with the text and the offset of the caret', async () => {
        const suggestionsOf = vi.fn(() => [USER]);
        const { host, model, shown } = editorOf('{ us');

        suggestModel(model, suggestionsOf);
        await askSuggestions(shown);

        await vi.waitFor(() => {
            expect(rowsOf(host).join(' ')).toContain('userName');
        });
        expect(suggestionsOf).toHaveBeenCalledWith('{ us', 4);
    }, 15_000);

    it('replace the word under the caret when one is taken', async () => {
        const { host, model, shown } = editorOf('{ us');

        suggestModel(model, () => [USER]);
        await askSuggestions(shown);
        await vi.waitFor(() => {
            expect(rowsOf(host)).not.toHaveLength(0);
        });
        shown.trigger('test', 'acceptSelectedSuggestion', {});

        expect(model.getValue()).toBe('{ userName');
    }, 15_000);

    it('say what each is and where from, replace past the caret and are found by both', async () => {
        const { host, model, shown } = editorOf('"sho"', 'json');
        const money: EditorSuggestion = {
            filterText: 'Money shop',
            from: 1,
            insertText: 'Money',
            kind: 'type',
            label: 'Money',
            note: 'shop',
            summary: 'An amount',
            to: 4,
        };

        const last: EditorSuggestion = { insertText: 'aaa', kind: 'other', label: 'aaa', to: 4 };

        shown.setPosition(model.getPositionAt(4));
        suggestModel(model, () => [
            { ...last, from: 1 },
            { ...money, sortText: '!Money' },
        ]);
        await askSuggestions(shown);
        await vi.waitFor(() => {
            expect(rowsOf(host).join(' ')).toMatch(/Money.*An amount.*shop/);
        });
        shown.trigger('test', 'acceptSelectedSuggestion', {});

        expect(model.getValue()).toBe('"Money"');
    }, 15_000);

    it('are given to the document that asked and to no other of the same language', async () => {
        const mine = editorOf('{ us');
        const other = editorOf('{ us');

        suggestModel(mine.model, () => [USER]);
        await askSuggestions(other.shown);

        await vi.waitFor(() => {
            expect(other.host.querySelector('.suggest-widget')?.textContent).toContain(
                'No suggestions',
            );
        });
        expect(rowsOf(other.host)).toEqual([]);
    }, 15_000);

    /** A snippet stops at each of its places, in order, for the reader to fill. */
    it('write a snippet with its places to fill', async () => {
        const { host, model, shown } = editorOf('', 'script');
        const snippet: EditorSuggestion = {
            insertText: 'mandor.test("${1:name}", () => {\n\t$0\n});',
            kind: 'snippet',
            label: 'test',
        };

        suggestModel(model, () => [snippet]);
        await askSuggestions(shown);
        await vi.waitFor(() => {
            expect(rowsOf(host)).not.toHaveLength(0);
        });
        shown.trigger('test', 'acceptSelectedSuggestion', {});

        expect(model.getValue()).toBe('mandor.test("name", () => {\n    \n});');
        expect(model.getValueInRange(shown.getSelection() ?? model.getFullModelRange())).toBe(
            'name',
        );
    }, 15_000);

    /** A name with a dash is no word: the whole of it, from where the caller says, is replaced. */
    it('replace from the offset the caller gives', async () => {
        const { host, model, shown } = editorOf('get("base-u', 'script');
        const name: EditorSuggestion = {
            from: 'get("'.length,
            insertText: 'base-url',
            kind: 'variable',
            label: 'base-url',
        };

        suggestModel(model, () => [name]);
        await askSuggestions(shown);
        await vi.waitFor(() => {
            expect(rowsOf(host)).not.toHaveLength(0);
        });
        shown.trigger('test', 'acceptSelectedSuggestion', {});

        expect(model.getValue()).toBe('get("base-url');
    }, 15_000);

    it('stop being given once the editor lets them go', async () => {
        const { host, model, shown } = editorOf('{ us');
        const given = suggestModel(model, () => [USER]);

        given.dispose();
        await askSuggestions(shown);

        await vi.waitFor(() => {
            expect(host.querySelector('.suggest-widget')?.textContent).toContain('No suggestions');
        });
    }, 15_000);
});
