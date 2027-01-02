import { useMessages, useOffReasons } from '@mandor/i18n';
import { useCalledSchema, UseModelButton } from '@mandor/models';
import { useLimitBytes } from '@mandor/prefs';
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

import { BinaryEncodingPalette } from '../../../../editor/BinaryEncodingPalette.js';
import { OtherPayloadForms } from '../../../../editor/OtherPayloadForms.js';
import { payloadLanguage } from '../../../../editor/payload-language.js';
import { PayloadTypePalette } from '../../../../editor/PayloadTypePalette.js';
import { PublishOptions } from '../../../../editor/PublishOptions.js';
import { WaitForAck } from '../../../../editor/WaitForAck.js';
import { NO_WAIT } from '../../../../events/event-kinds.js';
import { FormatButton } from '../../../../sheet/components/rail/FormatButton.js';
import { SHEET_KINDS } from '../../../../sheet/sheet-kinds.js';
import type { HeldMessage } from '../../lib/held-message.js';

type ToolsProps = {
    editor: RefObject<CodeEditorHandle | null>;
    message: HeldMessage;
    onEdit: (changes: Partial<HeldMessage>) => void;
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

/**
 * Whether it waits for an answer or how it is published, how the body is read, its layout and one made from the schema:
 * only a json body has the last two.
 */
function PayloadTools({ editor, message, onEdit, resource }: ToolsProps) {
    const messages = useMessages('messages');

    return (
        <>
            <EditorRailRule />
            <WaitForAck
                enabled={message.expectAck?.enabled === true}
                onChange={(enabled) => {
                    onEdit({ expectAck: { ...(message.expectAck ?? NO_WAIT), enabled } });
                }}
                transport={SHEET_KINDS[message.kind].transport}
            />
            <PublishOptions
                onChange={(part) => {
                    onEdit(part);
                }}
                publish={message}
                transport={SHEET_KINDS[message.kind].transport}
            />
            <OtherPayloadForms transport={SHEET_KINDS[message.kind].transport}>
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
                <BinaryEncodingPalette
                    encoding={message.binaryEncoding}
                    onValueChange={(binaryEncoding) => {
                        onEdit({ binaryEncoding });
                    }}
                    payloadType={message.payloadType}
                />
            </OtherPayloadForms>
            <JsonTools editor={editor} message={message} onEdit={onEdit} resource={resource} />
        </>
    );
}

function JsonTools({ editor, message, onEdit, resource }: ToolsProps) {
    const messages = useMessages('messages');
    const editorWords = useMessages('editor');
    const off = useOffReasons();
    const toast = useToast();
    const limit = useLimitBytes('limits.formatMb');
    const judged = useCalledSchema(message.schema).text;
    const read = useDraftState(schemaState, judged, resource);

    if (payloadLanguage(message.payloadType, message.payload, limit) !== 'jsonc') {
        return null;
    }

    function generate(): void {
        // The button is off by what was read at the last pause; the click reads the text now.
        if (schemaState(judged) !== 'ready') {
            return;
        }

        withSchemaToValue((schemaToValue) => {
            applyGeneratedPayload({
                apply: (payload) => {
                    onEdit({ payload });
                },
                ask: { notify: toast.notify, words: editorWords },
                generated: schemaToValue(judged),
                payload: message.payload,
                schema: judged,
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
            <UseModelButton
                editorOf={() => editor.current}
                onChange={(next) => {
                    onEdit({ schema: next });
                }}
                text={schema}
            />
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
    const limit = useLimitBytes('limits.formatMb');
    const read = useDraftState(payloadState, message.payload, resource);

    if (payloadLanguage(message.payloadType, message.payload, limit) !== 'jsonc') {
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
