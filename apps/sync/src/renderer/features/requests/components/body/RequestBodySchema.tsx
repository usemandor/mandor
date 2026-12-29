import { useMessages, useSchemaWords } from '@mandor/i18n';
import { useModelReferences, UseModelButton } from '@mandor/models';
import type { RequestBody } from '@mandor/schema';
import { useEditorArrival } from '@mandor/shell';
import { SchemaNote, SchemaPane, type EditorOptions, type SchemaPaneHandle } from '@mandor/ui';
import type { TemplateIssue } from '@mandor/validate';
import { useRef } from 'react';

import type { Generation } from '../../hooks/useBodySchemaGeneration.js';

type RequestBodySchemaProps = {
    body: RequestBody;
    /** The rules of the schema the body breaks. */
    broken: readonly TemplateIssue[];
    /** The schema the body tells, or nothing for a body that has no shape to tell. */
    generation: Generation | undefined;
    /** What is said of the models of the schema that could not be judged by. */
    modelNote?: string | undefined;
    onSchemaChange: (schema: string) => void;
    resource: string;
    schema: string;
};

const OPTIONS: EditorOptions = { wordWrap: 'on' };

/**
 * The JSON Schema the body of a request promises, in a tab of its own: the same pane the
 * messages of Realtime carry. The body it judges is the one on the Body tab, and under it, the
 * rules that body breaks; its options write into its text.
 */
export function RequestBodySchema({
    body,
    broken,
    generation,
    modelNote,
    onSchemaChange,
    resource,
    schema,
}: RequestBodySchemaProps) {
    const labels = useMessages('requests');
    const schemaWords = useSchemaWords();
    const options = useModelReferences(OPTIONS);
    const pane = useRef<SchemaPaneHandle>(null);

    useEditorArrival(() => pane.current?.editor ?? null, { resource, part: 'schema' }, schema);

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="request-body-schema">
            <SchemaNote>{modelNote}</SchemaNote>
            <SchemaPane
                editor={{
                    key: `request-body-schema-${resource}`,
                    language: 'json',
                    onValueChange: onSchemaChange,
                    value: schema,
                }}
                issues={schemaWords.issues(labels('body'), broken)}
                // The judged text is read only where a rule broke, and only a json body breaks any.
                judged={'content' in body ? body.content : undefined}
                labels={{
                    ...schemaWords.pane,
                    editor: labels('bodySchemaEditor'),
                    generate: labels('generateFromBody'),
                }}
                generateOff={generation?.off}
                onGenerate={generation?.run}
                options={options}
                ref={pane}
            >
                <UseModelButton
                    editorOf={() => pane.current?.editor ?? null}
                    onChange={onSchemaChange}
                    text={schema}
                />
            </SchemaPane>
        </div>
    );
}
