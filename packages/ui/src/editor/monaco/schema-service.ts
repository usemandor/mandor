// The same library the JSON language of Monaco carries, at the version it carries: the
// service of the standard and the documents it reads, with their own types.
import { getLanguageService } from 'vscode-json-languageservice';
import { TextDocument } from 'vscode-languageserver-textdocument';
import { editor, MarkerSeverity } from 'monaco-editor/editor/editor.api.js';

import { SCHEMA_DOCUMENTS } from './metaschemas/schema-schemas.js';

/**
 * The service of the standard (`vscode-json-languageservice`) over the documents of the
 * window, in the editor's own thread. The same service also rides inside Monaco behind a
 * worker, which would hold a copy of every JSON document the window opens, and a schema is
 * small: the service answers here, out of the metaschemas of the standard, which arrive as data.
 * Validation and nothing else: what a schema can still take, and what its words mean, are
 * read by `schema-assist.ts`, out of the standard as `@mandor/validate` holds it.
 */

/** One answer of the validation, in the words of the service. */
type ValidationOfService = {
    message: string;
    range: {
        end: { character: number; line: number };
        start: { character: number; line: number };
    };
    severity?: number | undefined;
};

/** The document of a model, as the service reads it: uri, language, version and text. */
type TextDocumentOfService = ReturnType<typeof TextDocument.create>;

/** The service of every schema document of the window: one thread, one instance. */
const service = getLanguageService({});

// The metaschema of the draft a document names — 2020-12 by the file pattern, draft-07 when
// the `$schema` says so — and nothing else, for a schema of the app never names another. No
// schema ever comes from the network: the ones of the standard arrive as data.
service.configure({
    schemas: SCHEMA_DOCUMENTS.map((document) => ({ ...document })),
    validate: true,
});

/** The documents the service reads, one per model the window holds in `json`. */
const documents = new Map<string, TextDocumentOfService>();

function documentOf(model: editor.ITextModel): TextDocumentOfService {
    const key = model.uri.toString();
    const found = documents.get(key);

    if (found === undefined) {
        const made = TextDocument.create(key, 'json', 1, model.getValue());

        documents.set(key, made);

        return made;
    }

    const text = model.getValue();

    if (found.getText() === text) {
        return found;
    }

    const next = TextDocument.create(key, 'json', found.version + 1, text);

    documents.set(key, next);

    return next;
}

/** Forgets the document of a model the window took away. */
export function forget(uri: string): void {
    documents.delete(uri);
}

/** The marks of the model, said where the editor reads them. */
export async function validate(model: editor.ITextModel): Promise<void> {
    const version = model.getVersionId();
    const document = documentOf(model);
    const jsonDocument = service.parseJSONDocument(document);
    const found = (await service.doValidation(document, jsonDocument, {
        // A schema of the app speaks JSONC: the comments are the document's own, and only a
        // trailing comma and what the metaschema refuses are said as errors.
        comments: 'ignore',
        schemaValidation: 'error',
        trailingCommas: 'error',
    })) as ValidationOfService[];

    // A model that closed or changed while it was read takes no marks from that reading.
    if (model.isDisposed() || model.getVersionId() !== version) {
        return;
    }

    editor.setModelMarkers(
        model,
        'json',
        found.map((diagnostic) => ({
            endColumn: diagnostic.range.end.character + 1,
            endLineNumber: diagnostic.range.end.line + 1,
            message: diagnostic.message,
            severity: diagnostic.severity === 2 ? MarkerSeverity.Warning : MarkerSeverity.Error,
            startColumn: diagnostic.range.start.character + 1,
            startLineNumber: diagnostic.range.start.line + 1,
        })),
    );
}
