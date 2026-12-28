import type { editor, IDisposable } from 'monaco-editor/editor/editor.api.js';

import { diagnosticsOf } from '../diagnostics-of.js';
import type { EditorSetup } from './construction-options.js';
import { fixModel } from './editor-fixes.js';
import { lintModel } from './editor-markers.js';
import { suggestModel } from './editor-suggestions.js';
import { ghostModel } from './ghost-text.js';
import { assistInstance } from './instance-assist.js';
import { describeSchema } from './schema-docs.js';
import { explainModel } from './script-diagnostics.js';
import { declareScript } from './script-language.js';
import { paintReferences } from './reference-decorations.js';
import { paintVariables } from './variable-decorations.js';

/** What is painted over the text of one view: the variables and the references. */
function paintsOf(
    shown: editor.ICodeEditor,
    { references, variables }: EditorSetup['options'],
): IDisposable[] {
    return [
        ...(variables === undefined ? [] : [paintVariables(shown, variables)]),
        ...(references === undefined ? [] : [paintReferences(shown, references)]),
    ];
}

/**
 * What the options add over the text: declarations, marks, fixes, suggestions, the words of the
 * standard, what the schema of a body offers, ghost text, variable tones and references.
 * Each one is let go with the setup that brought it.
 */
export function extrasOf(
    shown: editor.ICodeEditor,
    model: editor.ITextModel,
    setup: Pick<EditorSetup, 'language' | 'options'>,
): IDisposable[] {
    const checks = diagnosticsOf(setup.language, setup.options);
    const { check, declarations, fixes, ghostText, schemaDocs, schemaLint, suggest } =
        setup.options;

    return [
        ...(declarations === undefined ? [] : [declareScript(model, declarations)]),
        ...(checks === null ? [] : [lintModel(model, checks)]),
        ...(check === undefined ? [] : [explainModel(model, check)]),
        ...(fixes === undefined ? [] : [fixModel(model, fixes)]),
        ...(suggest === undefined ? [] : [suggestModel(model, suggest)]),
        ...(schemaDocs === undefined ? [] : [describeSchema(model, schemaDocs)]),
        ...(schemaLint === undefined ? [] : [assistInstance(model, schemaLint)]),
        ...(ghostText === undefined ? [] : [ghostModel(model, ghostText)]),
        ...paintsOf(shown, setup.options),
    ];
}
