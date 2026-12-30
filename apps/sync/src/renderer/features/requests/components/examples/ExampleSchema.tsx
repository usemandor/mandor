import { useMessages, useSchemaWords } from '@mandor/i18n';
import { useModelReferences, UseModelAction, UseModelButton } from '@mandor/models';
import {
    CodeEditor,
    EditorRail,
    EditorRailButton,
    EditorRailFrame,
    EmptyAction,
    EmptyActions,
    EmptyState,
    SchemaIssues,
    SchemaNote,
    SchemaSettings,
    offWhenBlank,
    withSchemaWords,
    type CodeEditorHandle,
    type EditorOptions,
} from '@mandor/ui';
import { fireAndForget, useEditorArrival, useTabResource } from '@mandor/shell';
import { useMemo, useRef } from 'react';

import {
    uncheckedOf,
    violationsAgainst,
    type ExampleComparison,
} from '../../lib/compare/compare-example.js';
import { textOfResponse } from '../../lib/example-of.js';
import { useUncheckedNote } from '../../../../response/hooks/useUncheckedNote.js';

export type ExampleSchemaTab = {
    /** Why the text of the schema cannot be read, when it cannot. */
    error?: string | undefined;
    /** Why the expected body gives nothing to write a schema from. */
    generateOff?: string | undefined;
    /** What is said of the models of the schema that could not be judged by. */
    modelNote?: string | undefined;
    /** Nothing says an answer keeps the schema: a model it calls was not judged by. */
    unproven?: boolean | undefined;
    /** Writes the schema from the expected body of the example. */
    onGenerate: () => void;
    onChange: (text: string) => void;
    /** The schema of the answer as text; `undefined` where there is none. */
    text: string | undefined;
};

type ExampleSchemaProps = ExampleSchemaTab & {
    /** How the answer of the last send stands against the example; `undefined` until one came. */
    comparison?: ExampleComparison | undefined;
    /** Who owns the text: the document of the schema is shared by every view of the example. */
    modelKey: string;
    /** The status of the answer the schema describes. */
    status: string;
};

const OPTIONS: EditorOptions = { lineNumbers: 'on', wordWrap: 'on' };

/**
 * The Schema tab: the shape the answer of the example must keep, as JSON Schema text. Without
 * one it says so and offers to write it from the expected body; with one it is the editor of
 * the text, with its rail of buttons beside it. It is the example's own: two
 * examples of one status answer to different shapes when their params ask for them. Its options
 * write into the text; under it, the rules the last answer broke, each one a click from where it
 * is written.
 */
export function ExampleSchema({
    comparison,
    error,
    generateOff,
    modelKey,
    modelNote,
    onChange,
    onGenerate,
    status,
    text,
}: ExampleSchemaProps) {
    const labels = useMessages('requests');
    const schemaWords = useSchemaWords();
    const editor = useRef<CodeEditorHandle>(null);
    const { docs, uncheckedPattern } = schemaWords.pane;
    const worded = useMemo(
        () => withSchemaWords(OPTIONS, { docs, uncheckedPattern }),
        [docs, uncheckedPattern],
    );
    const options = useModelReferences(worded);
    const unchecked = useUncheckedNote({
        ...uncheckedOf(comparison, text),
        model: modelNote,
    });
    const resource = useTabResource();

    useEditorArrival(() => editor.current, { resource, part: 'response-schema' }, text);

    if (text === undefined) {
        return (
            <EmptyState
                description={labels('exampleNoSchemaHint')}
                icon="schema"
                title={labels('exampleNoSchema', { status })}
            >
                <EmptyActions>
                    <EmptyAction
                        data-part="example-schema-generate"
                        icon="generate"
                        onClick={onGenerate}
                    >
                        {labels('exampleGenerateSchema')}
                    </EmptyAction>
                    <UseModelAction editorOf={() => editor.current} onChange={onChange} />
                </EmptyActions>
            </EmptyState>
        );
    }

    const issues = schemaWords.issues(
        labels('exampleSchemaReceived', { status: String(comparison?.received.status ?? '') }),
        violationsAgainst(comparison, text),
    );

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="example-schema">
            <SchemaNote>{error ?? unchecked}</SchemaNote>
            <SchemaIssues
                issues={issues}
                judged={comparison === undefined ? undefined : textOfResponse(comparison.received)}
                onPick={(issue) => {
                    editor.current?.selectPointer(issue.schemaPath);
                }}
                schema={text}
            >
                <EditorRailFrame>
                    <CodeEditor
                        labels={{ editor: labels('exampleSchemaEditor') }}
                        language="json"
                        modelKey={`${modelKey}#schema`}
                        onValueChange={onChange}
                        options={options}
                        ref={editor}
                        value={text}
                    />
                    <EditorRail label={schemaWords.pane.rail}>
                        <UseModelButton
                            editorOf={() => editor.current}
                            onChange={onChange}
                            text={text}
                        />
                        <EditorRailButton
                            icon="format"
                            label={schemaWords.pane.format}
                            off={offWhenBlank(text, schemaWords.pane.formatOff)}
                            onClick={() => {
                                // The layout is the editor's to run; the rail never waits for it.
                                fireAndForget(editor.current?.run('format'));
                            }}
                        />
                        <EditorRailButton
                            icon="generate"
                            label={labels('exampleRegenerateSchema')}
                            off={generateOff}
                            onClick={onGenerate}
                        />
                        <SchemaSettings
                            labels={schemaWords.pane.settings}
                            onChange={onChange}
                            text={text}
                        />
                    </EditorRail>
                </EditorRailFrame>
            </SchemaIssues>
        </div>
    );
}
