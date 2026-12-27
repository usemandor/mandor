import { editor, type IDisposable, languages } from 'monaco-editor/editor/editor.api.js';

import { PAUSE_MS } from './editor-markers.js';
import { completeSchema, hoverSchema } from './schema-assist.js';
import { SCHEMA_CONFIGURATION, SCHEMA_MONARCH } from './schema-grammar.js';
import { forget, validate } from './schema-service.js';

/**
 * The language of the schema editor: the standard JSON, with the service of the standard
 * (`vscode-json-languageservice`) behind it, reading every document of the app in the thread
 * of the window to validate it. What a schema can still take, and what each word of the standard
 * means, the editor reads out of `@mandor/validate`: keywords, values, references and names.
 */

// The registration the language rides on: one id, and the thread of the window behind it.
languages.register({
    aliases: ['JSON', 'json'],
    extensions: ['.json'],
    id: 'json',
});

// The words of the language, said once: the grammar and the pairs of the standard.
languages.setLanguageConfiguration('json', SCHEMA_CONFIGURATION);
languages.setMonarchTokensProvider('json', SCHEMA_MONARCH);

function validateIfJson(model: editor.ITextModel): void {
    if (model.getLanguageId() === 'json') {
        void validate(model);
    }
}

/**
 * A document is read whole, on the thread of the window: at once when it arrives, and once the
 * writing pauses from then on.
 */
function watch(model: editor.ITextModel): void {
    let pending: ReturnType<typeof setTimeout> | undefined;

    validateIfJson(model);
    model.onDidChangeContent(() => {
        clearTimeout(pending);
        pending = setTimeout(validateIfJson, PAUSE_MS, model);
    });
    model.onWillDispose(() => {
        clearTimeout(pending);
        forget(model.uri.toString());
    });
}

/** Everything the schema language adds to the window. It is added once, as the window loads. */
function mountJsonLanguage(): IDisposable[] {
    return [
        editor.onDidCreateModel(watch),
        editor.onDidChangeModelLanguage((event) => {
            validateIfJson(event.model);
        }),
        languages.registerCompletionItemProvider('json', {
            provideCompletionItems: (model, position) => completeSchema(model, position),
            triggerCharacters: ['"', ':'],
        }),
        languages.registerHoverProvider('json', {
            provideHover: (model, position) => hoverSchema(model, position),
        }),
    ];
}

// The language is added as the window loads: every editor that asks for `json` finds the
// service standing, the way the grammar and the configuration above are found.
mountJsonLanguage();
