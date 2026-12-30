import { useMessages, useSchemaWords } from '@mandor/i18n';
import { useModelReferences } from '@mandor/models';
import { useEditorArrival } from '@mandor/shell';
import {
    SchemaIssues,
    withSchemaWords,
    type CodeEditorHandle,
    type EditorOptions,
} from '@mandor/ui';
import type { SchemaField, TemplateIssue } from '@mandor/validate';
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
    writing: boolean;
};

/** The fields of the schema while it is read, its text while it is written. */
export function MessageSchemaPart({
    fields,
    resource,
    text,
    writing,
    ...written
}: MessageSchemaPartProps) {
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
