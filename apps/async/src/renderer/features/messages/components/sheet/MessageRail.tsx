import { useMessages, useOffReasons } from '@mandor/i18n';
import type { MessageItem } from '@mandor/schema';
import {
    EditorRailButton,
    EditorRailRule,
    offWhenBlank,
    useDraftState,
    useToast,
    type CodeEditorHandle,
} from '@mandor/ui';
import {
    applyGeneratedPayload,
    applyGeneratedSchema,
    payloadState,
    schemaOfDraft,
    schemaState,
    withSchemaToValue,
} from '@mandor/validate';
import type { ComponentType, RefObject } from 'react';

import { payloadLanguage } from '../../../../editor/payload-language.js';
import { PayloadTypePalette } from '../../../../editor/PayloadTypePalette.js';
import { FormatButton } from '../../../../sheet/components/rail/FormatButton.js';

type ToolsProps = {
    editor: RefObject<CodeEditorHandle | null>;
    message: MessageItem;
    onEdit: (changes: Partial<MessageItem>) => void;
    resource: string;
};

/** What each written part offers in the rail; the description offers nothing. */
const TOOLS: Readonly<Record<string, ComponentType<ToolsProps> | undefined>> = {
    payload: PayloadTools,
    schema: SchemaTools,
};

type MessageRailProps = ToolsProps & { section: string; writing: boolean };

/** The buttons of the open part, under the one that leaves the writing. */
export function MessageRail({ section, writing, ...tools }: MessageRailProps) {
    const Tools = TOOLS[section];

    if (!writing || Tools === undefined) {
        return null;
    }

    return <Tools {...tools} />;
}

/** How the body is read, its layout and one made from the schema: only a json one has either. */
function PayloadTools({ editor, message, onEdit, resource }: ToolsProps) {
    const messages = useMessages('messages');

    return (
        <>
            <EditorRailRule />
            <PayloadTypePalette
                label={messages('payloadTypeLabel')}
                names={{
                    binary: messages('payloadTypeBinary'),
                    json: messages('payloadTypeJson'),
                    text: messages('payloadTypeText'),
                }}
                onValueChange={(payloadType) => {
                    onEdit({ payloadType });
                }}
                payloadType={message.payloadType}
            />
            <JsonTools editor={editor} message={message} onEdit={onEdit} resource={resource} />
        </>
    );
}

function JsonTools({ editor, message, onEdit, resource }: ToolsProps) {
    const messages = useMessages('messages');
    const editorWords = useMessages('editor');
    const off = useOffReasons();
    const toast = useToast();
    const schema = message.schema ?? '';
    const read = useDraftState(schemaState, schema, resource);

    if (payloadLanguage(message.payloadType, message.payload) !== 'jsonc') {
        return null;
    }

    function generate(): void {
        // The button is off by what was read at the last pause; the click reads the text now.
        if (schemaState(schema) !== 'ready') {
            return;
        }

        withSchemaToValue((schemaToValue) => {
            applyGeneratedPayload({
                apply: (payload) => {
                    onEdit({ payload });
                },
                ask: { notify: toast.notify, words: editorWords },
                generated: schemaToValue(schema),
                payload: message.payload,
                schema,
            });
        });
    }

    return (
        <>
            <FormatButton editor={editor} off={offWhenBlank(message.payload, off.format)} />
            <EditorRailButton
                icon="generate"
                label={messages('generateFromSchema')}
                off={off.schema[read]}
                onClick={generate}
            />
        </>
    );
}

/** The layout of the schema, and a schema made from the body where the body is json. */
function SchemaTools({ editor, message, onEdit, resource }: ToolsProps) {
    const off = useOffReasons();
    const schema = message.schema ?? '';

    return (
        <>
            <EditorRailRule />
            <FormatButton editor={editor} off={offWhenBlank(schema, off.format)} />
            <SchemaFromBody editor={editor} message={message} onEdit={onEdit} resource={resource} />
        </>
    );
}

function SchemaFromBody({ message, onEdit, resource }: ToolsProps) {
    const messages = useMessages('messages');
    const editorWords = useMessages('editor');
    const off = useOffReasons();
    const toast = useToast();
    const read = useDraftState(payloadState, message.payload, resource);

    if (payloadLanguage(message.payloadType, message.payload) !== 'jsonc') {
        return null;
    }

    return (
        <EditorRailButton
            icon="generate"
            label={messages('schemaPaneGenerate')}
            off={off.payload[read]}
            onClick={() => {
                applyGeneratedSchema({
                    apply: (schema) => {
                        onEdit({ schema });
                    },
                    ask: { notify: toast.notify, words: editorWords },
                    generated: schemaOfDraft(message.payload),
                    payload: message.payload,
                    schema: message.schema ?? '',
                });
            }}
        />
    );
}
