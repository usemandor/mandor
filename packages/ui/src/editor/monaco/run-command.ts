import { editor, KeyCode, KeyMod } from 'monaco-editor/editor/editor.api.js';

import { formattedJsonc } from '../jsonc-format.js';
import { formattedMarkup } from '../markup-format.js';
import { replaceText } from './model-text.js';

/** What a button of the app runs on an editor, or a key of `editor.addEditorAction` below. */
export type EditorCommandId = 'format';

type Formatter = (text: string) => Promise<string | null> | string | null;

/** How each language is laid out. Prose has no layout to give, and bytes are never written. */
const FORMATTERS: Partial<Record<string, Formatter>> = {
    html: (text) => formattedMarkup(text, 'html'),
    // The schema editor has a language of its own, with its own services, over the same text.
    json: formattedJsonc,
    jsonc: formattedJsonc,
    xml: (text) => formattedMarkup(text, 'xml'),
};

/** The document, while it can be written; nothing while it is only read. */
function writable(shown: editor.ICodeEditor): editor.ITextModel | null {
    const model = shown.getModel();

    return shown.getOption(editor.EditorOption.readOnly) ? null : model;
}

/**
 * Writes the layout of the text as it stands when the layout arrives: the library that lays markup
 * out loads on first use, and the person keeps typing meanwhile. A text that moved is laid out
 * again while tries are left; after that it is left alone, as is a document that was closed.
 */
async function layOut(
    model: editor.ITextModel,
    formatter: Formatter,
    tries: number,
): Promise<boolean> {
    const version = model.getVersionId();
    const formatted = await formatter(model.getValue());

    if (formatted === null || model.isDisposed()) {
        return false;
    }

    if (model.getVersionId() !== version) {
        return tries > 1 && layOut(model, formatter, tries - 1);
    }

    replaceText(model, formatted);

    return true;
}

/** Lays the text out, as one step of undo. A text its language cannot read is left as it was. */
async function format(shown: editor.ICodeEditor): Promise<boolean> {
    const model = writable(shown);
    const formatter = model === null ? undefined : FORMATTERS[model.getLanguageId()];

    if (model === null || formatter === undefined) {
        return false;
    }

    return layOut(model, formatter, 2);
}

const COMMANDS: Record<EditorCommandId, (shown: editor.ICodeEditor) => Promise<boolean>> = {
    format,
};

/**
 * Runs one command on an editor, and says whether it did anything. It never fails: a button has
 * nowhere to put a refusal, so a layout that breaks is nothing done.
 */
export function runCommand(shown: editor.ICodeEditor, id: EditorCommandId): Promise<boolean> {
    return COMMANDS[id](shown).catch(() => false);
}

// The key other code editors lay a document out with, in every editor that can be written.
editor.addEditorAction({
    id: 'mandor.format',
    keybindings: [KeyMod.Shift | KeyMod.Alt | KeyCode.KeyF],
    label: 'Format Document',
    precondition: '!editorReadonly',
    run: async (shown) => {
        await runCommand(shown, 'format');
    },
});
