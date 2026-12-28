import { useMessages, useSchemaWords } from '@mandor/i18n';
import { useModelNote, useModelReferences } from '@mandor/models';
import { useEditorArrival } from '@mandor/shell';
import {
    SchemaIssues,
    SchemaNote,
    withSchemaWords,
    type CodeEditorHandle,
    type EditorOptions,
} from '@mandor/ui';
import type { SchemaField, TemplateIssue, UncheckedModel } from '@mandor/validate';
import { useMemo, type RefObject } from 'react';

import { SheetCode } from '../../../../sheet/components/parts/SheetCode.js';
import { SheetSchema } from '../../../../sheet/components/parts/SheetSchema.js';

type MessageSchemaPartProps = {
    broken: readonly TemplateIssue[];
    editor: RefObject<CodeEditorHandle | null>;
    fields: readonly SchemaField[] | null;
    judged: string;
    onChange: (schema: string) => void;
    resource: string;
    text: string;
    /** The models of the schema the body was not set against. */
    unchecked: readonly UncheckedModel[];
    writing: boolean;
};

/** The schema of the message, under what was not checked of it. */
export function MessageSchemaPart({ unchecked, ...written }: MessageSchemaPartProps) {
    const note = useModelNote(unchecked);

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="message-schema-part">
            <SchemaNote>{note}</SchemaNote>
            <div className="min-h-0 flex-1">
                <Schema {...written} />
            </div>
        </div>
    );
}

/** The fields of the schema while it is read, its text while it is written. */
function Schema({
    fields,
    resource,
    text,
    writing,
    ...written
}: Omit<MessageSchemaPartProps, 'unchecked'>) {
    const modelKey = `message-schema-${resource}`;

    if (!writing) {
        return <SheetSchema fields={fields} modelKey={modelKey} text={text} />;
    }

    return <SchemaText modelKey={modelKey} resource={resource} text={text} {...written} />;
}

type SchemaTextProps = Pick<
    MessageSchemaPartProps,
    'broken' | 'editor' | 'judged' | 'onChange' | 'resource' | 'text'
> & { modelKey: string };

/** The text of the schema, with what the body breaks of it listed under it. */
function SchemaText({
    broken,
    editor,
    judged,
    modelKey,
    onChange,
    resource,
    text,
}: SchemaTextProps) {
    const messages = useMessages('messages');
    const editorWords = useMessages('editor');
    const schemaWords = useSchemaWords();
    const { docs, uncheckedPattern } = schemaWords.pane;
    const worded = useMemo<EditorOptions>(
        () => withSchemaWords({}, { docs, uncheckedPattern }),
        [docs, uncheckedPattern],
    );
    const options = useModelReferences(worded);

    useEditorArrival(() => editor.current, { resource, part: 'schema' }, text);

    return (
        <div className="flex h-full min-h-0 flex-col" data-part="sheet-schema-editor">
            <SchemaIssues
                issues={schemaWords.issues(editorWords('schemaSubjectPayload'), broken)}
                judged={judged}
                onPick={(issue) => {
                    editor.current?.selectPointer(issue.schemaPath);
                }}
                schema={text}
            >
                <SheetCode
                    label={messages('schemaEditor')}
                    language="json"
                    modelKey={modelKey}
                    onChange={onChange}
                    options={options}
                    ref={editor}
                    value={text}
                />
            </SchemaIssues>
        </div>
    );
}
