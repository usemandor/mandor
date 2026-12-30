import { afterEach, describe, expect, it } from 'vitest';

import { loadEditorMessages } from '../../src/editor/editor-messages.js';

type NlsGlobals = { _VSCODE_NLS_LANGUAGE?: string; _VSCODE_NLS_MESSAGES?: readonly string[] };

const nls = globalThis as NlsGlobals;

/** The bundle writes globals the editor of a later file would read: they go with the test. */
afterEach(() => {
    document.documentElement.removeAttribute('lang');
    delete nls._VSCODE_NLS_LANGUAGE;
    delete nls._VSCODE_NLS_MESSAGES;
});

describe('the language the editor is read in', () => {
    /** Monaco carries English written into its own source: loading a bundle for it is weight. */
    it('loads nothing for the language the editor was written in', async () => {
        document.documentElement.lang = 'en';

        await loadEditorMessages();

        expect(nls._VSCODE_NLS_LANGUAGE).toBeUndefined();
    });

    /** The window says which language it is read in, and the editor is read in that one too. */
    it.each([
        ['de', 'de'],
        ['es', 'es'],
        ['fr', 'fr'],
        ['ja', 'ja'],
        ['ko', 'ko'],
        ['pt', 'pt-br'],
        ['ru', 'ru'],
        ['zh', 'zh-cn'],
    ])('loads for %s the messages Monaco ships as %s', async (language, bundle) => {
        document.documentElement.lang = language;

        await loadEditorMessages();

        expect(nls._VSCODE_NLS_LANGUAGE).toBe(bundle);
        expect(nls._VSCODE_NLS_MESSAGES?.length).toBeGreaterThan(0);
    });

    it('stays in English for Hindi, which Monaco does not ship', async () => {
        document.documentElement.lang = 'hi';

        await loadEditorMessages();

        expect(nls._VSCODE_NLS_LANGUAGE).toBeUndefined();
    });
});
