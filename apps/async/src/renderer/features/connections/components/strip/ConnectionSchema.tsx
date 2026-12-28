import { useMessages, useOffReasons, useSchemaWords } from '@mandor/i18n';
import { useModelNote, useModelReferences, UseModelButton } from '@mandor/models';
import type { MessagePayloadType } from '@mandor/schema';
import { useEditorArrival } from '@mandor/shell';
import {
    applyGeneratedSchema,
    payloadState,
    schemaOfDraft,
    type TemplateIssue,
    type UncheckedModel,
} from '@mandor/validate';
import {
    SchemaNote,
    SchemaPane,
    useDraftState,
    useToast,
    type EditorOptions,
    type SchemaPaneHandle,
} from '@mandor/ui';
import { useRef, type PropsWithChildren } from 'react';

import type { ComposerEvent } from '../../../../events/composer-events-store.js';

type ConnectionSchemaProps = PropsWithChildren<{
    /** The rules of the schema the payload about to leave breaks. */
    broken: readonly TemplateIssue[];
    connectionId: string;
    /** The event being composed, or nothing while the composer holds free text. */
    event: ComposerEvent | undefined;
    onSchemaChange: (schema: string) => void;
    payloadType: MessagePayloadType;
    /** The models of the schema the payload was not set against. */
    unchecked?: readonly UncheckedModel[] | undefined;
}>;

const OPTIONS: EditorOptions = { wordWrap: 'on' };

/**
 * The schema of the event being composed, in a tab of its own. It is written in the standard
 * `json` language, and the body it asks for is one button away — the same generation, under
 * the same protection, the schema tab of a message carries. Under it, the rules the payload
 * about to leave breaks; its options write into its text. What is written inside leads the
 * rail of the editor.
 */
export function ConnectionSchema({
    broken,
    children,
    connectionId,
    event,
    onSchemaChange,
    payloadType,
    unchecked = [],
}: ConnectionSchemaProps) {
    const messages = useMessages('connections');
    const editorWords = useMessages('editor');
    const schemaWords = useSchemaWords();
    const toast = useToast();
    const payload = event === undefined ? '' : event.payload;
    const schema = event === undefined ? '' : event.schema;
    const eventResource = event?.eventResource ?? '';
    const documentKey =
        eventResource === ''
            ? `composer-schema-${connectionId}`
            : `event-schema-${connectionId}-${eventResource}`;
    const off = useOffReasons();
    const read = useDraftState(payloadState, payload, documentKey);
    const options = useModelReferences(OPTIONS);
    const note = useModelNote(unchecked);
    const pane = useRef<SchemaPaneHandle>(null);

    useEditorArrival(
        () => pane.current?.editor ?? null,
        { resource: event?.eventResource, part: 'schema' },
        schema,
    );

    function onGenerateClick(): void {
        applyGeneratedSchema({
            apply: onSchemaChange,
            ask: { notify: toast.notify, words: editorWords },
            generated: schemaOfDraft(payload),
            payload,
            schema,
        });
    }

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="connection-schema">
            <SchemaNote>{note}</SchemaNote>
            <SchemaPane
                editor={{
                    key: documentKey,
                    language: 'json',
                    onValueChange: onSchemaChange,
                    value: schema,
                }}
                issues={schemaWords.issues(editorWords('schemaSubjectPayload'), broken)}
                judged={payload}
                labels={{
                    ...schemaWords.pane,
                    editor: messages('schemaEditor'),
                    generate: messages('schemaPaneGenerate'),
                }}
                generateOff={off.payload[read]}
                onGenerate={
                    event === undefined || payloadType !== 'json' ? undefined : onGenerateClick
                }
                options={options}
                ref={pane}
            >
                <UseModelButton
                    editorOf={() => pane.current?.editor ?? null}
                    onChange={onSchemaChange}
                    text={schema}
                />
                {children}
            </SchemaPane>
        </div>
    );
}
