import { useMessages, useSchemaWords } from '@mandor/i18n';
import { fireAndForget, useEditorArrival, useTab } from '@mandor/shell';
import {
    CodeEditor,
    EditorRail,
    EditorRailButton,
    EditorRailFrame,
    offWhenBlank,
    SchemaSettings,
    withSchemaWords,
    type CodeEditorHandle,
    type EditorOptions,
} from '@mandor/ui';
import { useMemo, useRef } from 'react';

import { useModelReferences } from '../../hooks/useModelReferences.js';
import { useModelText } from '../../hooks/useModelText.js';
import { UseModelButton } from '../picker/UseModelButton.js';

const OPTIONS: EditorOptions = { lineNumbers: 'on', wordWrap: 'on' };

/** The schema of a model, written as any JSON Schema of the window, with its rail beside. */
export function ModelSchemaEditor() {
    const messages = useMessages('models');
    const words = useSchemaWords();
    const { resource } = useTab();
    const { text, write } = useModelText(resource);
    const editor = useRef<CodeEditorHandle>(null);
    const { docs, uncheckedPattern, rail, format, formatOff, settings } = words.pane;
    const worded = useMemo(
        () => withSchemaWords(OPTIONS, { docs, uncheckedPattern }),
        [docs, uncheckedPattern],
    );
    const options = useModelReferences(worded);

    useEditorArrival(() => editor.current, { resource, part: 'schema' }, text?.schema);

    if (text === undefined) {
        return null;
    }

    const onChange = (schema: string) => {
        write({ schema });
    };

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="model-schema">
            <EditorRailFrame>
                <CodeEditor
                    labels={{ editor: messages('schemaEditor') }}
                    language="json"
                    modelKey={`${resource}#schema`}
                    onValueChange={onChange}
                    options={options}
                    ref={editor}
                    value={text.schema}
                />
                <EditorRail label={rail}>
                    <UseModelButton
                        editorOf={() => editor.current}
                        onChange={onChange}
                        text={text.schema}
                    />
                    <EditorRailButton
                        icon="format"
                        label={format}
                        off={offWhenBlank(text.schema, formatOff)}
                        onClick={() => {
                            // The layout is the editor's to run; the rail never waits for it.
                            fireAndForget(editor.current?.run('format'));
                        }}
                    />
                    <SchemaSettings labels={settings} onChange={onChange} text={text.schema} />
                </EditorRail>
            </EditorRailFrame>
        </div>
    );
}
